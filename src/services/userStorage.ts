import { useFinanceStore } from '@/stores/financeStore';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { useAuthStore, UserProfile } from '@/stores/authStore';
import { usePreferencesStore, StorageMode } from '@/stores/preferencesStore';
import { api, hasAuthToken } from '@/services/apiClient';
import { useMasteryStore } from '@/stores/masteryStore';
import {
  QuantraVaultPayload,
  writeLocalDeviceVault,
  readLocalDeviceVault,
  deleteLocalDeviceVault,
} from '@/services/localVaultService';
import {
  pushVaultToGoogleDrive,
  pullVaultFromGoogleDrive,
  DriveSyncResult,
} from '@/services/googleDriveStorage';
import {
  INITIAL_ASSETS,
  INITIAL_TRANSACTIONS,
  INITIAL_EXPENSES,
  INITIAL_INCOMES,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_POLICIES,
  INITIAL_GOALS,
  INITIAL_HISTORY,
  INITIAL_AI_MESSAGES,
} from '@/data/mockData';
import { computeAdaptiveBlueprint, UserAdaptiveInputs } from '@/services/adaptiveLifeEngine';
import { IntelligenceRepository } from '@/intelligence/storage/IntelligenceRepository';
import { ConversationService } from '@/copilot/conversation/ConversationService';
import { ActionAuditService } from '@/copilot/safety/ActionAuditService';
import { ConfirmationManager } from '@/copilot/safety/ConfirmationManager';
import { IdempotencyManager } from '@/copilot/safety/IdempotencyManager';

export function getUserStorageKey(user: { id?: string; email?: string } | null): string {
  if (!user || (!user.id && !user.email)) return 'lifeos_guest';
  const identifier = user.email || user.id || 'anonymous';
  return `lifeos_usr_${identifier.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
}

let isClearing = false;
let cloudSyncTimeout: any = null;
let driveSyncTimeout: any = null;

function isDemoUserProfile(user: UserProfile | null): boolean {
  if (!user) return false;
  return (
    user.id === 'demo_varun_senthil_kumar' ||
    user.id === 'demo_guest_investor' ||
    user.email === 'varun@quantra.io' ||
    user.email === 'investor@quantra.io' ||
    useAuthStore.getState().isDemoMode
  );
}

export function buildCurrentVaultPayload(user: UserProfile | null): QuantraVaultPayload {
  const finState = useFinanceStore.getState();
  const lifeState = useLifeOSStore.getState();
  const prefs = usePreferencesStore.getState();
  const isLocal = user?.email?.endsWith('@local.device');
  const folderName = isLocal
    ? user!.email.replace(/@local\.device$/, '')
    : undefined;

  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    deviceId: prefs.deviceId || 'local_device',
    userEmail: user?.email || 'local@quantra.device',
    userDisplayName: user?.fullName || undefined,
    folderName,
    financeState: {
      assets: finState.assets,
      transactions: finState.transactions,
      expenses: finState.expenses,
      incomes: finState.incomes,
      calendarEvents: finState.calendarEvents,
      debts: finState.debts,
      policies: finState.policies,
      goals: finState.goals,
      emergencyTargetMonths: finState.emergencyTargetMonths,
      monthlyNetIncome: (finState as any).monthlyNetIncome || 0,
      monthlyLivingAllocation: (finState as any).monthlyLivingAllocation || 0,
      history: finState.history,
      currency: finState.currency,
      aiMessages: finState.aiMessages,
      bills: finState.bills,
    },
    lifeosState: {
      tasks: lifeState.tasks,
      wellness: lifeState.wellness,
      workoutSessions: lifeState.workoutSessions,
      mealLogs: lifeState.mealLogs,
      habits: lifeState.habits,
      focusSessions: lifeState.focusSessions,
      learningItems: lifeState.learningItems,
      learningBooks: lifeState.learningBooks,
      documents: lifeState.documents,
      emergencyInfo: lifeState.emergencyInfo,
      adminChecklists: lifeState.adminChecklists,
      userInputs: lifeState.userInputs,
      activeBlueprint: lifeState.activeBlueprint,
      userLocation: lifeState.userLocation,
      weeklyMealPlan: lifeState.weeklyMealPlan,
    },
    intelligenceState: IntelligenceRepository.exportSnapshot(),
    copilotState: {
      conversations: ConversationService.exportState(),
      audit: ActionAuditService.exportState(),
      confirmations: ConfirmationManager.exportState(),
      idempotency: IdempotencyManager.exportState(),
    },
  };
}

function sanitizeFinanceState(parsedFin: Record<string, any>): Record<string, any> {
  if (parsedFin.debts && Array.isArray(parsedFin.debts)) {
    parsedFin.debts = parsedFin.debts.filter((d: any) => d.id !== 'debt_hdfc_home_1');
  }
  if (parsedFin.policies && Array.isArray(parsedFin.policies)) {
    parsedFin.policies = parsedFin.policies.filter(
      (p: any) => p.id !== 'pol_hdfc_ergo_optima' && p.id !== 'pol_tata_aia_term'
    );
  }
  if (parsedFin.goals && Array.isArray(parsedFin.goals)) {
    parsedFin.goals = parsedFin.goals.filter(
      (g: any) =>
        g.id !== 'goal_emergency_fund' &&
        g.id !== 'goal_dream_home' &&
        g.id !== 'goal_child_edu'
    );
  }
  if (parsedFin.calendarEvents && Array.isArray(parsedFin.calendarEvents)) {
    parsedFin.calendarEvents = parsedFin.calendarEvents.filter(
      (e: any) => e.id !== 'cev_sip_nifty50_01'
    );
  }
  return parsedFin;
}

function sanitizeLifeOSState(parsedLife: Record<string, any>): Record<string, any> {
  if (
    parsedLife.emergencyInfo &&
    (parsedLife.emergencyInfo.primaryContactName === 'Jane S T' ||
      parsedLife.emergencyInfo.physicianName === 'Dr. Arvind Sharma (MD)')
  ) {
    parsedLife.emergencyInfo = null;
  }
  if (
    parsedLife.userInputs &&
    parsedLife.userInputs.age === 29 &&
    parsedLife.userInputs.heightCm === 175 &&
    parsedLife.userInputs.weightKg === 74
  ) {
    parsedLife.userInputs = {
      age: '',
      gender: '',
      heightCm: '',
      weightKg: '',
      fitnessGoal: '',
      intensityLevel: '',
      dietaryPreference: '',
      workHoursPerDay: '',
      riskProfile: '',
    };
  }
  if (
    parsedLife.wellness &&
    parsedLife.wellness.heightCm === 175 &&
    parsedLife.wellness.weightKg === 70
  ) {
    parsedLife.wellness.heightCm = 0;
    parsedLife.wellness.weightKg = 0;
    parsedLife.wellness.targetWeightKg = 0;
  }
  return parsedLife;
}

export async function hydrateStoresFromVault(
  user: UserProfile | null,
  payload: QuantraVaultPayload
): Promise<void> {
  if (!user || !user.email) return;
  const userKey = getUserStorageKey(user);

  isClearing = true;
  try {
    if (payload.financeState && typeof payload.financeState === 'object') {
      useFinanceStore.setState(sanitizeFinanceState({ ...payload.financeState }));
    }
    if (payload.lifeosState && typeof payload.lifeosState === 'object') {
      useLifeOSStore.setState(sanitizeLifeOSState({ ...payload.lifeosState }));
    }
    if (payload.intelligenceState && typeof payload.intelligenceState === 'object') {
      IntelligenceRepository.hydrateSnapshot(payload.intelligenceState as any);
    }
    if (payload.copilotState && typeof payload.copilotState === 'object') {
      ConversationService.hydrateState((payload.copilotState as any).conversations);
      ActionAuditService.hydrateState((payload.copilotState as any).audit);
      ConfirmationManager.hydrateState((payload.copilotState as any).confirmations);
      IdempotencyManager.hydrateState((payload.copilotState as any).idempotency);
    }
    useMasteryStore.getState().syncWithActualUserData();
    await writeLocalDeviceVault(userKey, payload);
  } finally {
    isClearing = false;
  }
}

/**
 * Pushes the complete in-memory state of Finance & LifeOS stores to Quantra Cloud DB
 * (only active when storageMode === 'QUANTRA_CLOUD').
 */
export async function syncUserDataToCloud(user: UserProfile | null): Promise<void> {
  if (!user || !user.email || !hasAuthToken()) return;
  if (usePreferencesStore.getState().storageMode !== 'QUANTRA_CLOUD') return;
  if (isDemoUserProfile(user) || isClearing) return;

  try {
    const payload = buildCurrentVaultPayload(user);
    await api.userSync.pushRemoteState({
      financeState: payload.financeState,
      lifeosState: payload.lifeosState,
    });
    usePreferencesStore.getState().setSyncStatus({
      lastSyncedAt: new Date().toISOString(),
      lastSyncError: null,
    });
  } catch (err) {
    console.warn('[UserStorage] Cloud sync deferred or failed:', err);
  }
}

/**
 * Pulls the latest cloud state from Quantra Cloud DB when storageMode === 'QUANTRA_CLOUD'.
 */
export async function pullUserDataFromCloud(user: UserProfile | null): Promise<boolean> {
  if (!user || !user.email || !hasAuthToken()) return false;
  if (usePreferencesStore.getState().storageMode !== 'QUANTRA_CLOUD') return false;
  if (isDemoUserProfile(user) || isClearing) return false;

  try {
    const res = await api.userSync.fetchRemoteState();
    if (res?.success && res.data) {
      const { financeState, lifeosState } = res.data;
      const userKey = getUserStorageKey(user);

      isClearing = true;
      try {
        if (financeState && typeof financeState === 'object') {
          useFinanceStore.setState(financeState);
        }
        if (lifeosState && typeof lifeosState === 'object') {
          useLifeOSStore.setState(lifeosState);
        }
        useMasteryStore.getState().syncWithActualUserData();
        await writeLocalDeviceVault(userKey, buildCurrentVaultPayload(user));
        usePreferencesStore.getState().setSyncStatus({
          lastSyncedAt: new Date().toISOString(),
          lastSyncError: null,
        });
      } finally {
        isClearing = false;
      }

      return true;
    }
  } catch (err) {
    console.warn('[UserStorage] Failed to pull remote cloud state:', err);
  }
  return false;
}

/**
 * Pulls the latest user vault from personal Google Drive `appDataFolder`.
 */
export async function pullUserDataFromGoogleDrive(
  user: UserProfile | null,
  passphrase?: string
): Promise<DriveSyncResult> {
  if (!user || isDemoUserProfile(user) || isClearing) {
    return { success: false, action: 'NO_CHANGE' };
  }

  const res = await pullVaultFromGoogleDrive(passphrase);
  if (res.success && res.remotePayload) {
    await hydrateStoresFromVault(user, res.remotePayload);
  }
  return res;
}

/**
 * Saves current in-memory state of Finance and LifeOS stores to the active storage target:
 * - Always persists to durable native Device Storage + localStorage cache
 * - If GOOGLE_DRIVE: debounced push to Google Drive `appDataFolder`
 * - If QUANTRA_CLOUD: debounced push to `/api/user/sync-state`
 */
export function saveUserScopedData(user: UserProfile | null): void {
  if (!user || (!user.id && !user.email)) return;
  const userKey = getUserStorageKey(user);
  const isDemo = isDemoUserProfile(user);
  const prefs = usePreferencesStore.getState();

  try {
    const payload = buildCurrentVaultPayload(user);
    void writeLocalDeviceVault(userKey, payload);

    if (isDemo || isClearing) return;

    if (prefs.storageMode === 'LOCAL_ONLY') {
      prefs.setSyncStatus({
        lastSyncedAt: payload.updatedAt,
        lastSyncError: null,
        pendingDriveSync: false,
      });
      return;
    }

    if (prefs.storageMode === 'GOOGLE_DRIVE') {
      if (driveSyncTimeout) clearTimeout(driveSyncTimeout);
      driveSyncTimeout = setTimeout(() => {
        void pushVaultToGoogleDrive(buildCurrentVaultPayload(user));
      }, 1500);
      return;
    }

    if (prefs.storageMode === 'QUANTRA_CLOUD' && hasAuthToken()) {
      if (cloudSyncTimeout) clearTimeout(cloudSyncTimeout);
      cloudSyncTimeout = setTimeout(() => {
        void syncUserDataToCloud(user);
      }, 1200);
    }
  } catch (err) {
    console.error('[UserStorage] Failed to save user-scoped data:', err);
  }
}

/**
 * Synchronously captures the user's current in-memory data and flushes any
 * pending remote sync BEFORE logout clears the active stores.
 * Prevents debounced timers from firing after logout and overwriting Drive with empty state.
 */
export function flushUserStorageBeforeLogout(user: UserProfile | null): void {
  if (driveSyncTimeout) {
    clearTimeout(driveSyncTimeout);
    driveSyncTimeout = null;
  }
  if (cloudSyncTimeout) {
    clearTimeout(cloudSyncTimeout);
    cloudSyncTimeout = null;
  }
  if (!user || (!user.id && !user.email) || isDemoUserProfile(user)) return;

  const userKey = getUserStorageKey(user);
  const prefs = usePreferencesStore.getState();

  try {
    const payload = buildCurrentVaultPayload(user);
    void writeLocalDeviceVault(userKey, payload);

    if (prefs.storageMode === 'GOOGLE_DRIVE') {
      void pushVaultToGoogleDrive(payload);
    } else if (prefs.storageMode === 'QUANTRA_CLOUD' && hasAuthToken()) {
      void syncUserDataToCloud(user);
    }
  } catch (err) {
    console.error('[UserStorage] Failed to flush user-scoped data before logout:', err);
  }
}

/**
 * Manually forces an immediate sync for the active storage provider.
 */
export async function syncActiveStorageNow(
  user: UserProfile | null,
  passphrase?: string
): Promise<{ success: boolean; message: string }> {
  if (!user) return { success: false, message: 'No active user session.' };
  const userKey = getUserStorageKey(user);
  const prefs = usePreferencesStore.getState();
  const payload = buildCurrentVaultPayload(user);

  await writeLocalDeviceVault(userKey, payload);

  if (prefs.storageMode === 'LOCAL_ONLY') {
    prefs.setSyncStatus({
      lastSyncedAt: payload.updatedAt,
      lastSyncError: null,
      pendingDriveSync: false,
    });
    return { success: true, message: 'Saved securely to this device.' };
  }

  if (prefs.storageMode === 'GOOGLE_DRIVE') {
    const res = await pushVaultToGoogleDrive(payload, passphrase);
    return {
      success: res.success,
      message:
        res.message ||
        (res.success
          ? 'Synced securely to your personal Google Drive.'
          : 'Google Drive sync could not complete.'),
    };
  }

  if (prefs.storageMode === 'QUANTRA_CLOUD') {
    await syncUserDataToCloud(user);
    return { success: true, message: 'Synced to Quantra Cloud.' };
  }

  return { success: false, message: 'Unknown storage mode.' };
}

/**
 * Switches the user's preferred storage location and migrates current data cleanly.
 */
export async function switchStorageModeWithMigration(
  user: UserProfile | null,
  nextMode: StorageMode,
  passphrase?: string
): Promise<{ success: boolean; message: string }> {
  if (!user) return { success: false, message: 'Sign in first to change storage settings.' };
  const prefs = usePreferencesStore.getState();
  const userKey = getUserStorageKey(user);
  const currentPayload = buildCurrentVaultPayload(user);

  await writeLocalDeviceVault(userKey, currentPayload);
  prefs.setStorageMode(nextMode, true);

  if (nextMode === 'LOCAL_ONLY') {
    prefs.setSyncStatus({
      lastSyncedAt: currentPayload.updatedAt,
      lastSyncError: null,
      pendingDriveSync: false,
    });
    return {
      success: true,
      message: 'Switched to Device-Only Vault. All your data is stored locally on this device.',
    };
  }

  if (nextMode === 'GOOGLE_DRIVE') {
    const res = await pushVaultToGoogleDrive(currentPayload, passphrase);
    if (res.success) {
      return {
        success: true,
        message: 'Switched to Personal Google Drive and backed up your current data.',
      };
    }
    return {
      success: false,
      message:
        res.message ||
        'Switched to Google Drive mode. Connect your Google account below to complete initial upload.',
    };
  }

  // QUANTRA_CLOUD
  if (!hasAuthToken()) {
    return {
      success: false,
      message: 'Quantra Cloud requires signing in with a Quantra Cloud email & password.',
    };
  }
  await syncUserDataToCloud(user);
  return {
    success: true,
    message: 'Switched to Quantra Cloud and uploaded your current data.',
  };
}

/**
 * Loads the user's isolated storage into active in-memory stores.
 */
export function loadUserScopedData(user: UserProfile | null): void {
  if (!user || (!user.id && !user.email)) return;
  const userKey = getUserStorageKey(user);
  const isDemo = isDemoUserProfile(user);

  if (isDemo) {
    useFinanceStore.setState({
      assets: INITIAL_ASSETS,
      transactions: INITIAL_TRANSACTIONS,
      expenses: INITIAL_EXPENSES,
      incomes: INITIAL_INCOMES,
      calendarEvents: INITIAL_CALENDAR_EVENTS,
      debts: [
        {
          id: 'debt_demo_1',
          title: 'HDFC Priority Home Loan',
          category: 'HOME_LOAN',
          lender: 'HDFC Bank',
          originalPrincipal: 15000,
          currentOutstanding: 4500,
          interestRate: 8.55,
          monthlyEmi: 320,
          emiDueDay: 5,
          startDate: '2023-01-10',
          tenureMonths: 120,
          repayments: [],
        },
      ],
      policies: INITIAL_POLICIES,
      goals: INITIAL_GOALS,
      emergencyTargetMonths: 6,
      history: INITIAL_HISTORY,
      currency: 'INR',
      aiMessages: INITIAL_AI_MESSAGES,
    });

    const demoInputs: UserAdaptiveInputs = {
      age: 28,
      gender: 'MALE',
      heightCm: 178,
      weightKg: 73.5,
      fitnessGoal: 'FAT_LOSS',
      intensityLevel: 'MODERATE_FITNESS',
      dietaryPreference: 'BALANCED_NON_VEG',
      workHoursPerDay: 8,
      riskProfile: 'AGGRESSIVE',
    };

    const demoBlueprint = computeAdaptiveBlueprint(demoInputs);

    useLifeOSStore.setState({
      userInputs: demoInputs,
      activeBlueprint: demoBlueprint,
      wellness: {
        heightCm: 178,
        weightKg: 73.5,
        targetWeightKg: 70,
        workoutMinutesLogged: 45,
        caloriesLogged: 1680,
        caloriesTarget: 2200,
        waterLitersLogged: 2.25,
        waterTargetLiters: 3.0,
        sleepHours: 7.5,
      },
      tasks: [
        {
          id: 'task_demo_1',
          title: 'Rebalance Q4 Equity & Index Fund Allocations',
          category: 'FINANCE',
          priority: 'HIGH',
          status: 'TODO',
          badgeLabel: 'High Priority',
          time: '11:00 AM',
          iconSymbol: '₹',
        },
        {
          id: 'task_demo_2',
          title: 'Morning Push Day: 45m Chest & Triceps Protocol',
          category: 'WELLNESS',
          priority: 'MEDIUM',
          status: 'COMPLETED',
          badgeLabel: 'Done',
          time: '07:30 AM',
          iconSymbol: '♡',
        },
        {
          id: 'task_demo_3',
          title: 'Log Daily Macro Protein & 3L Water Target',
          category: 'WELLNESS',
          priority: 'HIGH',
          status: 'TODO',
          badgeLabel: '2.25L / 3L',
          time: '02:00 PM',
          iconSymbol: '♡',
        },
        {
          id: 'task_demo_4',
          title: 'Review System Design Chapter 5: Distributed Caching',
          category: 'LEARNING',
          priority: 'MEDIUM',
          status: 'TODO',
          badgeLabel: 'In Progress',
          time: '05:30 PM',
          iconSymbol: '§',
        },
        {
          id: 'task_demo_5',
          title: 'File Q3 Medical Insurance Claim Receipts into Vault',
          category: 'LIFEADMIN',
          priority: 'LOW',
          status: 'COMPLETED',
          badgeLabel: 'Archived',
          time: 'Yesterday',
          iconSymbol: '◇',
        },
      ],
      habits: [
        {
          id: 'hbt_1',
          title: 'Drink 3L Hydration Target',
          category: 'ANYTIME',
          streakCount: 14,
          isCompletedToday: false,
          icon: '💧',
        },
        {
          id: 'hbt_2',
          title: 'Morning 45-Min Workout',
          category: 'MORNING',
          streakCount: 8,
          isCompletedToday: true,
          icon: '⚡',
        },
        {
          id: 'hbt_3',
          title: 'Zero Unplanned Expense Day',
          category: 'EVENING',
          streakCount: 6,
          isCompletedToday: true,
          icon: '₹',
        },
        {
          id: 'hbt_4',
          title: 'Read 20 Pages Non-Fiction',
          category: 'AFTERNOON',
          streakCount: 21,
          isCompletedToday: false,
          icon: '📚',
        },
      ],
    });

    useMasteryStore.getState().syncWithActualUserData();
    return;
  }

  try {
    // 1. Immediate synchronous hydration from localStorage cache
    const rawFin = localStorage.getItem(`${userKey}_finance`);
    const rawLife = localStorage.getItem(`${userKey}_lifeos`);

    if (rawFin) {
      useFinanceStore.setState(sanitizeFinanceState(JSON.parse(rawFin)));
    } else {
      try {
        localStorage.removeItem('finance-storage');
      } catch {}
      useFinanceStore.getState().resetToFreshPortfolio(user.fullName);
    }

    if (rawLife) {
      useLifeOSStore.setState(sanitizeLifeOSState(JSON.parse(rawLife)));
    } else {
      try {
        localStorage.removeItem('lifeos-storage');
      } catch {}
      useLifeOSStore.getState().resetToFreshState();
    }
    useMasteryStore.getState().syncWithActualUserData();

    // 2. Async durable check against native Capacitor Filesystem (in case WebView localStorage was cleared)
    void readLocalDeviceVault(userKey).then((nativeVault) => {
      if (nativeVault && (!rawFin || !rawLife)) {
        void hydrateStoresFromVault(user, nativeVault);
      }
    });

    // 3. Remote sync strictly gated by user's selected storageMode
    const mode = usePreferencesStore.getState().storageMode;
    if (mode === 'GOOGLE_DRIVE' && !isClearing) {
      void pullUserDataFromGoogleDrive(user);
    } else if (mode === 'QUANTRA_CLOUD' && hasAuthToken() && !isClearing) {
      void pullUserDataFromCloud(user);
    }
  } catch (err) {
    console.error('[UserStorage] Failed to load user-scoped data:', err);
    useFinanceStore.getState().resetToFreshPortfolio(user.fullName);
    useLifeOSStore.getState().resetToFreshState();
  }
}

/**
 * Fully wipes and resets ALL data for the given user.
 */
export function resetAllUserData(user: UserProfile | null): void {
  isClearing = true;
  try {
    useFinanceStore.getState().resetToFreshPortfolio(user?.fullName || 'User');
    useLifeOSStore.getState().resetToFreshState();

    if (user && user.email) {
      const userKey = getUserStorageKey(user);
      void deleteLocalDeviceVault(userKey);
      saveUserScopedData(user);
    }

    if (
      usePreferencesStore.getState().storageMode === 'QUANTRA_CLOUD' &&
      hasAuthToken()
    ) {
      api.portfolio
        .resetToFresh()
        .catch((err) => console.debug('[SQLite Sync] Reset portfolio backend:', err));
    }
  } finally {
    isClearing = false;
  }
}

/**
 * Clears all in-memory stores back to a clean empty state on logout.
 */
export function clearActiveUserStores(): void {
  if (driveSyncTimeout) {
    clearTimeout(driveSyncTimeout);
    driveSyncTimeout = null;
  }
  if (cloudSyncTimeout) {
    clearTimeout(cloudSyncTimeout);
    cloudSyncTimeout = null;
  }
  isClearing = true;
  try {
    try {
      localStorage.removeItem('finance-storage');
      localStorage.removeItem('lifeos-storage');
    } catch {}
    useFinanceStore.getState().resetToFreshPortfolio('');
    useLifeOSStore.getState().resetToFreshState();
    useMasteryStore.getState().resetToFreshState();
    IntelligenceRepository.clearAll();
    ConversationService.clear();
    ActionAuditService.clear();
    ConfirmationManager.clear();
    IdempotencyManager.clear();
  } finally {
    isClearing = false;
  }
}

let autoSaveInitialized = false;

/**
 * Automatically subscribes to store changes and flushes pending Google Drive syncs when online.
 */
export function initUserStorageAutoSave(): void {
  if (autoSaveInitialized) return;
  autoSaveInitialized = true;

  useFinanceStore.subscribe(() => {
    if (isClearing) return;
    const auth = useAuthStore.getState();
    if (auth.isAuthenticated && auth.user) {
      saveUserScopedData(auth.user);
    }
  });

  useLifeOSStore.subscribe(() => {
    if (isClearing) return;
    const auth = useAuthStore.getState();
    if (auth.isAuthenticated && auth.user) {
      saveUserScopedData(auth.user);
    }
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      const prefs = usePreferencesStore.getState();
      const auth = useAuthStore.getState();
      if (
        prefs.storageMode === 'GOOGLE_DRIVE' &&
        prefs.pendingDriveSync &&
        auth.isAuthenticated &&
        auth.user &&
        !isDemoUserProfile(auth.user)
      ) {
        void pushVaultToGoogleDrive(buildCurrentVaultPayload(auth.user));
      }
    });
  }
}

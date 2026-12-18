import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  AppUsageRecord,
  RehabOverrideLog,
  RehabRule,
  UsageThresholds,
} from '@/types/screenTime';
import { DEFAULT_USAGE_THRESHOLDS } from '@/services/screenTimeClassifier';
import { nativeScreenMonitor } from '@/services/nativeScreenMonitor';

export const SAMPLE_ANDROID_USAGE_DATA: AppUsageRecord[] = [
  {
    packageName: 'com.instagram.android',
    appName: 'Instagram',
    category: 'SOCIAL_MEDIA',
    totalMinutes: 112,
    launchCount: 34,
    longestSessionMinutes: 28,
    buckets: { MORNING: 18, AFTERNOON: 24, EVENING: 32, LATE_NIGHT: 38 },
    lastUsedTimestamp: Date.now() - 12 * 60_000,
  },
  {
    packageName: 'com.google.android.youtube',
    appName: 'YouTube',
    category: 'VIDEO_ENTERTAINMENT',
    totalMinutes: 64,
    launchCount: 14,
    longestSessionMinutes: 26,
    buckets: { MORNING: 6, AFTERNOON: 15, EVENING: 25, LATE_NIGHT: 18 },
    lastUsedTimestamp: Date.now() - 35 * 60_000,
  },
  {
    packageName: 'com.whatsapp',
    appName: 'WhatsApp',
    category: 'COMMUNICATION',
    totalMinutes: 38,
    launchCount: 22,
    longestSessionMinutes: 8,
    buckets: { MORNING: 10, AFTERNOON: 14, EVENING: 10, LATE_NIGHT: 4 },
    lastUsedTimestamp: Date.now() - 5 * 60_000,
  },
  {
    packageName: 'com.google.android.apps.docs',
    appName: 'Google Docs',
    category: 'PRODUCTIVE',
    totalMinutes: 52,
    launchCount: 6,
    longestSessionMinutes: 24,
    buckets: { MORNING: 28, AFTERNOON: 24, EVENING: 0, LATE_NIGHT: 0 },
    lastUsedTimestamp: Date.now() - 90 * 60_000,
  },
  {
    packageName: 'app.quantra.standalone',
    appName: 'Quantra Life OS',
    category: 'PRODUCTIVE',
    totalMinutes: 29,
    launchCount: 5,
    longestSessionMinutes: 14,
    buckets: { MORNING: 14, AFTERNOON: 5, EVENING: 10, LATE_NIGHT: 0 },
    lastUsedTimestamp: Date.now(),
  },
];

interface ScreenTimeStoreState {
  apps: AppUsageRecord[];
  rehabRules: RehabRule[];
  overrideLogs: RehabOverrideLog[];
  activeOverrides: Record<string, number>;
  thresholds: UsageThresholds;
  rehabServiceEnabled: boolean;
  lastSyncedAt: number | null;
  isDemoData: boolean;

  setApps: (apps: AppUsageRecord[], isDemo?: boolean) => void;
  upsertRehabRule: (rule: Omit<RehabRule, 'id' | 'createdAt'> & { id?: string }) => void;
  toggleRehabRule: (id: string) => void;
  deleteRehabRule: (id: string) => void;
  grantEmergencyOverride: (packageName: string, appName: string, reason: string, minutes?: number) => void;
  setRehabServiceEnabled: (enabled: boolean) => void;
  updateThresholds: (patch: Partial<UsageThresholds>) => void;
  syncFromAndroid: () => Promise<boolean>;
  loadSampleData: () => void;
}

export const useScreenTimeStore = create<ScreenTimeStoreState>()(
  persist(
    (set, get) => ({
      apps: [],
      rehabRules: [],
      overrideLogs: [],
      activeOverrides: {},
      thresholds: DEFAULT_USAGE_THRESHOLDS,
      rehabServiceEnabled: false,
      lastSyncedAt: null,
      isDemoData: false,

      setApps: (apps, isDemo = false) =>
        set({ apps, lastSyncedAt: Date.now(), isDemoData: isDemo }),

      upsertRehabRule: (incoming) => {
        set((state) => {
          const existingIdx = state.rehabRules.findIndex(
            (r) => r.id === incoming.id || r.packageName === incoming.packageName
          );
          let nextRules: RehabRule[];
          if (existingIdx >= 0) {
            nextRules = state.rehabRules.map((r, idx) =>
              idx === existingIdx ? { ...r, ...incoming, id: r.id } : r
            );
          } else {
            nextRules = [
              {
                ...incoming,
                id: `rehab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                createdAt: new Date().toISOString().split('T')[0],
              },
              ...state.rehabRules,
            ];
          }
          void nativeScreenMonitor.syncRehabRules(nextRules, state.rehabServiceEnabled);
          return { rehabRules: nextRules };
        });
      },

      toggleRehabRule: (id) => {
        set((state) => {
          const nextRules = state.rehabRules.map((r) =>
            r.id === id ? { ...r, enabled: !r.enabled } : r
          );
          void nativeScreenMonitor.syncRehabRules(nextRules, state.rehabServiceEnabled);
          return { rehabRules: nextRules };
        });
      },

      deleteRehabRule: (id) => {
        set((state) => {
          const nextRules = state.rehabRules.filter((r) => r.id !== id);
          void nativeScreenMonitor.syncRehabRules(nextRules, state.rehabServiceEnabled);
          return { rehabRules: nextRules };
        });
      },

      grantEmergencyOverride: (packageName, appName, reason, minutes = 5) => {
        const expiresAt = Date.now() + minutes * 60_000;
        const log: RehabOverrideLog = {
          id: `ovr_${Date.now()}`,
          packageName,
          appName,
          reason: reason.trim() || 'Urgent check-in',
          timestamp: Date.now(),
          durationMinutes: minutes,
        };
        set((state) => ({
          activeOverrides: { ...state.activeOverrides, [packageName]: expiresAt },
          overrideLogs: [log, ...state.overrideLogs].slice(0, 50),
        }));
      },

      setRehabServiceEnabled: (enabled) => {
        set({ rehabServiceEnabled: enabled });
        void nativeScreenMonitor.syncRehabRules(get().rehabRules, enabled);
      },

      updateThresholds: (patch) =>
        set((state) => ({ thresholds: { ...state.thresholds, ...patch } })),

      syncFromAndroid: async () => {
        if (!nativeScreenMonitor.isSupported()) return false;
        const [apps, nativeLogs] = await Promise.all([
          nativeScreenMonitor.fetchTodayAppUsage(),
          nativeScreenMonitor.fetchOverrideLogs(),
        ]);
        if (apps.length > 0) {
          set((state) => ({
            apps,
            lastSyncedAt: Date.now(),
            isDemoData: false,
            overrideLogs: nativeLogs.length > 0 ? nativeLogs : state.overrideLogs,
          }));
          return true;
        }
        return false;
      },

      loadSampleData: () =>
        set({
          apps: SAMPLE_ANDROID_USAGE_DATA,
          lastSyncedAt: Date.now(),
          isDemoData: true,
        }),
    }),
    {
      name: 'quantra-screen-time-storage',
    }
  )
);

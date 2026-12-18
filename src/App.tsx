import { useState, useEffect, lazy, Suspense } from 'react';
import { useFinanceStore } from '@/stores/financeStore';
import { useAuthStore } from '@/stores/authStore';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { initUserStorageAutoSave, loadUserScopedData } from '@/services/userStorage';
import { consumeGoogleOAuthHashIfPresent } from '@/services/googleDriveStorage';
import {
  initModalBackSystem,
  syncSectionWithUrl,
  setExitConfirmationHandler,
  confirmAppExit,
} from '@/services/modalBackHandler';
import { initErrorTelemetry } from '@/services/errorTelemetry';
import { getWaterReminderSettings, scheduleWaterReminders } from '@/services/waterReminderService';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { PrivacyTermsModal } from '@/components/legal/PrivacyTermsModal';
import { LifeOSHeader } from '@/components/layout/LifeOSHeader';
import { SectionSwitcher } from '@/components/layout/SectionSwitcher';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { LifeOverviewWorkspace } from '@/components/overview/LifeOverviewWorkspace';
import { AdaptiveBlueprintModal } from '@/components/adaptive/AdaptiveBlueprintModal';
import { AddTransactionModal } from '@/components/transactions/AddTransactionModal';
import { FloatingAiChatWidget } from '@/components/ai/FloatingAiChatWidget';
import { FloatingDailyPlanWidget } from '@/components/wellness/FloatingDailyPlanWidget';
import { DemoTourGuide } from '@/components/tour/DemoTourGuide';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { DemoAuthModal } from '@/components/auth/DemoAuthModal';
import { DemoModeBanner } from '@/components/layout/DemoModeBanner';
import { AppLaunchSplash } from '@/components/ui/AppLaunchSplash';
import { OtaUpdateBanner } from '@/components/ui/OtaUpdateBanner';
import { motion, AnimatePresence } from 'framer-motion';

const FinanceWorkspace = lazy(() =>
  import('@/components/finance/FinanceWorkspace').then((m) => ({ default: m.FinanceWorkspace }))
);
const WellnessWorkspace = lazy(() =>
  import('@/components/wellness/WellnessWorkspace').then((m) => ({ default: m.WellnessWorkspace }))
);
const UnifiedOperationsWorkspace = lazy(() =>
  import('@/components/operations/UnifiedOperationsWorkspace').then((m) => ({
    default: m.UnifiedOperationsWorkspace,
  }))
);
const ApplicationAdminWorkspace = lazy(() =>
  import('@/components/admin/ApplicationAdminWorkspace').then((m) => ({
    default: m.ApplicationAdminWorkspace,
  }))
);

export function App() {
  const { syncWithBackend } = useFinanceStore();
  const { isAuthenticated, user } = useAuthStore();
  const { currentSection, fetchLifeOSData } = useLifeOSStore();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState(false);
  const [showOpeningSplash, setShowOpeningSplash] = useState(true);
  const [showSignInSplash, setShowSignInSplash] = useState(false);
  const [wasAuthenticated, setWasAuthenticated] = useState(isAuthenticated);

  useEffect(() => {
    if (!wasAuthenticated && isAuthenticated && user) {
      setShowSignInSplash(true);
    }
    setWasAuthenticated(isAuthenticated);
  }, [isAuthenticated, user, wasAuthenticated]);

  useEffect(() => {
    setExitConfirmationHandler(() => setIsExitConfirmOpen(true));
    return () => setExitConfirmationHandler(null);
  }, []);

  useEffect(() => {
    initErrorTelemetry();
    initModalBackSystem();
    initUserStorageAutoSave();
    void consumeGoogleOAuthHashIfPresent().then((res) => {
      if (res.connected && res.email) {
        void useAuthStore.getState().loginWithGoogleDrive(res.email, res.name);
      }
    });
    if (isAuthenticated && user) {
      loadUserScopedData(user);
      const waterSettings = getWaterReminderSettings();
      if (waterSettings.enabled) {
        void scheduleWaterReminders(
          waterSettings,
          () => {
            const w = useLifeOSStore.getState().wellness;
            return {
              logged: w.waterLitersLogged,
              target: w.waterTargetLiters || 2.5,
            };
          },
          undefined,
          { preserveExistingSchedule: true }
        );
      }
      // Only sync with remote Quantra Cloud backend when user chose QUANTRA_CLOUD mode
      const mode = usePreferencesStore.getState().storageMode;
      if (mode === 'QUANTRA_CLOUD' && !useAuthStore.getState().isDemoMode) {
        syncWithBackend();
        fetchLifeOSData();
      }
    }
  }, [isAuthenticated, user, syncWithBackend, fetchLifeOSData]);

  // Synchronize active section with URL hash & navigation history stack
  useEffect(() => {
    syncSectionWithUrl(currentSection);
  }, [currentSection]);

  // Show 3s opening splash before loading any app screen
  if (showOpeningSplash) {
    return (
      <ErrorBoundary>
        <AnimatePresence mode="wait">
          <AppLaunchSplash
            key="opening-splash"
            mode="opening"
            onComplete={() => setShowOpeningSplash(false)}
          />
        </AnimatePresence>
      </ErrorBoundary>
    );
  }

  // If user is not authenticated, show the customer Login / Register screen
  if (!isAuthenticated || !user) {
    return (
      <ErrorBoundary>
        <AuthScreen />
      </ErrorBoundary>
    );
  }

  if (showSignInSplash) {
    return (
      <ErrorBoundary>
        <AnimatePresence mode="wait">
          <AppLaunchSplash
            key="signin-splash"
            mode="signing-in"
            userName={user.fullName || user.email?.split('@')[0]}
            onComplete={() => setShowSignInSplash(false)}
          />
        </AnimatePresence>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#f4f6fa] text-[#243047] flex flex-col font-sans selection:bg-[#a47b3c] selection:text-white">
      {/* 0. Demo Mode Read-Only Banner */}
      <DemoModeBanner />

      {/* 1. LifeOS Sticky Command Header (72px) */}
      <LifeOSHeader />

      {/* 2. Sticky Section Switcher (Desktop: Top Sticky Tab Bar; Mobile: Fixed Bottom Bar) */}
      <div className="hidden sm:block">
        <SectionSwitcher />
      </div>

      {/* 3. Main Workspace Container */}
      <main className="flex-1 w-full max-w-[1500px] min-w-0 mx-auto p-3.5 sm:p-7 space-y-5 sm:space-y-6 pb-28 sm:pb-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSection}
            className="w-full min-w-0"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            {/* Workspace 1: Life Overview */}
            {currentSection === 'overview' && <LifeOverviewWorkspace />}

            {/* Workspace 2: Financial Portfolio (Holdings, Debts, Insurance, Ledger, Goals) */}
            {currentSection === 'finance' && (
              <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading Finance workspace...</div>}>
                <FinanceWorkspace
                  onOpenAddTradeModal={() => setIsAddModalOpen(true)}
                />
              </Suspense>
            )}

            {/* Workspace 3: Fitness & Wellness (BMI Calculator, Workouts, Food, Water) */}
            {currentSection === 'wellness' && (
              <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading Wellness workspace...</div>}>
                <WellnessWorkspace />
              </Suspense>
            )}

            {/* Unified Operations Workspace: Combines Tasks, Career & Life Admin */}
            {(currentSection === 'productivity' ||
              currentSection === 'learning' ||
              currentSection === 'lifeadmin') && (
              <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading Operations workspace...</div>}>
                <UnifiedOperationsWorkspace
                  initialSubTab={
                    currentSection === 'learning'
                      ? 'career'
                      : currentSection === 'lifeadmin'
                      ? 'admin'
                      : 'tasks'
                  }
                />
              </Suspense>
            )}

            {/* Workspace 8: Application Admin & Platform Governance (Strict Super Admin Gate) */}
            {currentSection === 'appadmin' && user?.email?.toLowerCase().trim() === 'admin@quantra.io' && (
              <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading Admin workspace...</div>}>
                <ApplicationAdminWorkspace />
              </Suspense>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* 4. Footer */}
      <footer className="text-center text-[#6f7c91] text-xs py-8 border-t border-[#e4e9f1] bg-white/50 space-y-2">
        <p>
          LifeOS · Personal Life Command Centre. Connected cross-module workspaces backed by persistent SQLite engine.
        </p>
        <button
          type="button"
          onClick={() => setIsPrivacyOpen(true)}
          className="text-[11px] font-bold text-[#17365d] hover:underline cursor-pointer"
        >
          Privacy Policy &amp; Terms of Service
        </button>
      </footer>

      {/* 5. Mobile Native Bottom Navigation Bar */}
      <MobileBottomNav />

      {/* 6. Modals & Onboarding Tour */}
      <DemoAuthModal />
      <DemoTourGuide />
      <AdaptiveBlueprintModal />
      <FloatingDailyPlanWidget />
      <FloatingAiChatWidget />
      <AddTransactionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
      />
      <PrivacyTermsModal
        isOpen={isPrivacyOpen}
        onClose={() => setIsPrivacyOpen(false)}
      />

      {/* 7. Exit App Confirmation Modal */}
      {isExitConfirmOpen && (
        <div
          onClick={() => setIsExitConfirmOpen(false)}
          className="fixed inset-0 z-[10100] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm exit Quantra"
          data-testid="exit-confirm-modal"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl border border-[#e4e9f1] shadow-2xl p-6 space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-[#243047]">
                Close Quantra?
              </h3>
              <p className="text-xs text-[#6f7c91] leading-relaxed">
                Are you sure you want to exit? Any unsubmitted changes in an open screen will not be saved.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                data-testid="exit-stay-btn"
                onClick={() => setIsExitConfirmOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Stay in App
              </button>
              <button
                type="button"
                data-testid="exit-confirm-btn"
                onClick={() => {
                  setIsExitConfirmOpen(false);
                  confirmAppExit();
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Exit App
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
      <OtaUpdateBanner />
    </ErrorBoundary>
  );
}

export default App;

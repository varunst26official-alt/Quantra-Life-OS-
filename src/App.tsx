import { useState, useEffect } from 'react';
import { useFinanceStore } from '@/stores/financeStore';
import { useAuthStore } from '@/stores/authStore';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { initUserStorageAutoSave, loadUserScopedData } from '@/services/userStorage';
import { consumeGoogleOAuthHashIfPresent } from '@/services/googleDriveStorage';
import { initModalBackSystem, syncSectionWithUrl } from '@/services/modalBackHandler';
import { LifeOSHeader } from '@/components/layout/LifeOSHeader';
import { SectionSwitcher } from '@/components/layout/SectionSwitcher';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { LifeOverviewWorkspace } from '@/components/overview/LifeOverviewWorkspace';
import { FinanceWorkspace } from '@/components/finance/FinanceWorkspace';
import { WellnessWorkspace } from '@/components/wellness/WellnessWorkspace';
import { UnifiedOperationsWorkspace } from '@/components/operations/UnifiedOperationsWorkspace';
import { ApplicationAdminWorkspace } from '@/components/admin/ApplicationAdminWorkspace';
import { AdaptiveBlueprintModal } from '@/components/adaptive/AdaptiveBlueprintModal';
import { AddTransactionModal } from '@/components/transactions/AddTransactionModal';
import { FloatingAiChatWidget } from '@/components/ai/FloatingAiChatWidget';
import { FloatingDailyPlanWidget } from '@/components/wellness/FloatingDailyPlanWidget';
import { DemoTourGuide } from '@/components/tour/DemoTourGuide';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { DemoAuthModal } from '@/components/auth/DemoAuthModal';
import { DemoModeBanner } from '@/components/layout/DemoModeBanner';
import { motion, AnimatePresence } from 'framer-motion';

export function App() {
  const { syncWithBackend } = useFinanceStore();
  const { isAuthenticated, user } = useAuthStore();
  const { currentSection, fetchLifeOSData } = useLifeOSStore();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  useEffect(() => {
    initModalBackSystem();
    initUserStorageAutoSave();
    void consumeGoogleOAuthHashIfPresent().then((res) => {
      if (res.connected && res.email) {
        void useAuthStore.getState().loginWithGoogleDrive(res.email, res.name);
      }
    });
    if (isAuthenticated && user) {
      loadUserScopedData(user);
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

  // If user is not authenticated, show the customer Login / Register screen
  if (!isAuthenticated || !user) {
    return <AuthScreen />;
  }

  return (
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
              <FinanceWorkspace
                onOpenAddTradeModal={() => setIsAddModalOpen(true)}
              />
            )}

            {/* Workspace 3: Fitness & Wellness (BMI Calculator, Workouts, Food, Water) */}
            {currentSection === 'wellness' && <WellnessWorkspace />}

            {/* Unified Operations Workspace: Combines Tasks, Career & Life Admin */}
            {(currentSection === 'productivity' ||
              currentSection === 'learning' ||
              currentSection === 'lifeadmin') && (
              <UnifiedOperationsWorkspace
                initialSubTab={
                  currentSection === 'learning'
                    ? 'career'
                    : currentSection === 'lifeadmin'
                    ? 'admin'
                    : 'tasks'
                }
              />
            )}

            {/* Workspace 8: Application Admin & Platform Governance (Strict Super Admin Gate) */}
            {currentSection === 'appadmin' && user?.email?.toLowerCase().trim() === 'admin@quantra.io' && (
              <ApplicationAdminWorkspace />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* 4. Footer */}
      <footer className="text-center text-[#6f7c91] text-xs py-8 border-t border-[#e4e9f1] bg-white/50">
        <p>
          LifeOS · Personal Life Command Centre. Connected cross-module workspaces backed by persistent SQLite engine.
        </p>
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
    </div>
  );
}

export default App;

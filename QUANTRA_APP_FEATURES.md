# Quantra Life OS — Complete Application & Feature Documentation

- **Application Name:** Quantra (`lifeos` v1.9.0)
- **Live Web App:** https://lifeos-command-centre.vercel.app/
- **Repository:** `https://github.com/varunst26official-alt/Quantra-Life-OS-.git` (`main`)
- **Mobile App IDs (Capacitor 8):**
  - Standalone APK/AAB: `app.quantra.standalone` ([Quantra-Standalone.apk](Quantra-Standalone.apk), [Quantra-Standalone.aab](Quantra-Standalone.aab))
  - WebViewer Build: `app.quantra.webviewer`

---

## 1. Platform Architecture & Tech Stack

- **Frontend:** React + TypeScript + Vite (`src/App.tsx`), Tailwind CSS, Framer Motion, Zustand stores (`financeStore`, `authStore`, `lifeosStore`, `preferencesStore`), Lucide icons.
- **Mobile Runtime:** Capacitor 8 (`@capacitor/core`, `@capacitor/android`, `@capacitor/ios`, `@capacitor/app`, `@capacitor/local-notifications`) with Android hardware back-button / modal history management (`src/services/modalBackHandler.ts`) and mobile bottom navigation (`MobileBottomNav.tsx`).
- **Backend API (`server/src/`):** Node.js TypeScript server with SQLite/database schema (`server/src/db/`) and modular REST routes (`authRoutes`, `portfolioRoutes`, `transactionRoutes`, `debtRoutes`, `goalRoutes`, `insuranceRoutes`, `calendarRoutes`, `lifeosRoutes`, `aiRoutes`, `communityRoutes`, `userSyncRoutes`, `adminRoutes`).
- **Testing & Quality:** Playwright E2E suite (`tests/interactive-workout-drawer.spec.ts`, etc.), `tsc -b && vite build`, `oxlint`.

---

## 2. Authentication, Privacy & User-Owned Storage

- **Auth & Onboarding (`AuthScreen.tsx`, `DemoAuthModal.tsx`, `DemoModeBanner.tsx`):**
  - **Google Sign-In / Google Drive Sync:** OAuth flow (`src/services/googleOAuthRedirect.ts`, `src/services/googleDriveStorage.ts`) reading/writing privately to the user's own Google Drive `appDataFolder` (`https://www.googleapis.com/auth/drive.appdata`).
  - **On-Device Encrypted Vault:** `src/services/localVaultService.ts` + `src/services/vaultCrypto.ts` for device-local storage.
  - **User-Scoped Auto-Save:** `src/services/userStorage.ts` (`initUserStorageAutoSave`, `loadUserScopedData`) isolates and persists per-user state across refreshes.
  - **Instant Demo Access:** Preloaded investor/demo portfolio with guided walkthrough (`DemoTourGuide.tsx`).
  - **Data Settings & Legal (`DataSettingsModal.tsx`, `PrivacyTermsModal.tsx`, `public/privacy.html`, `public/terms.html`):** Storage mode switching, privacy policy, and terms of service.

---

## 3. Core Workspaces & Features

### 3.1 Life Overview (`LifeOverviewWorkspace.tsx`)
- Unified command centre summarizing net worth, wellness metrics, daily agenda, and adaptive life recommendations.
- **Adaptive Life Blueprint (`AdaptiveBlueprintModal.tsx`, `src/services/adaptiveLifeEngine.ts`):** Computes personalized BMR/TDEE (Mifflin-St Jeor), macro targets, hydration targets, 7-day workout split, financial asset allocation, and daily productivity schedule.

### 3.2 Finance & Wealth (`FinanceWorkspace.tsx`)
- **Portfolio & Holdings (`StatCards.tsx`, `PortfolioChart.tsx`, `AllocationDonut.tsx`, `HoldingsTable.tsx`, `StockSearchService.ts`):** Net worth tracking, asset allocation visualization, live stock search, and trade recording (`AddTransactionModal.tsx`, `TransactionTable.tsx`).
- **Monthly Income & Allocation Engine (`MonthlyIncomeAllocationCard.tsx`, `MonthlyInflowAllocationModal.tsx`):** Real-time commitment allocation across Debts/EMIs, Goal SIPs, Living & Bills, and Investable Surplus Buffer.
- **Smart Ingestion Hub (`SmartIngestionHubModal.tsx`, `BankStatementManager.tsx`, `pdfExtractorService.ts`, `bankStatementService.ts`, `casStatementService.ts`, `gpayStatementService.ts`, `smsParserService.ts`, `nativeTransactionScanner.ts`):** Automated parsing of bank statements, CAS mutual fund statements, GPay exports, PDFs, and SMS alerts.
- **Cash Flow, Calendar & Bills (`CashFlowVisualizationCard.tsx`, `CalendarLedgerManager.tsx`, `FinancialCalendarWidget.tsx`, `BillReminder.tsx`):** Cash-flow visualization, bill reminders, and financial calendar ledger.
- **Debts, Insurance & Emergency Vault (`DebtRepaymentManager.tsx`, `InsuranceManager.tsx`, `CommitmentsVaultManager.tsx`, `EmergencyVaultHealthScore.tsx`):** Debt payoff planning, policy tracking, and emergency runway scoring.
- **Goals, FIRE, SIP, Tax & Market Intel (`GoalMilestoneManager.tsx`, `FireCalculatorWidget.tsx`, `SipCalculator.tsx`, `TaxOptimizer.tsx`, `StockPredictor.tsx`, `MarketIntelligenceFeed.tsx`):** Goal milestones, FIRE & SIP calculators, tax optimization, stock predictions, and market intelligence feed.

### 3.3 Fitness, Workouts & Nutrition (`WellnessWorkspace.tsx`)
- **Biometrics & Hydration:** Adult BMI screening calculator, body weight slider (`40–160 kg`), target weight tracking, and clinical water hydration tracker (`35 ml/kg + workout factor` with quick `+250 ml`, `+500 ml`, `+750 ml`, `+1.0 L` buttons).
- **Workout Style & Equipment Selector:**
  - 4 full 7-day protocols (`HOME_GYM`, `COMMERCIAL_GYM`, `BODYWEIGHT_FLOOR`, `CARDIO_CONDITIONING`) — documented in full in [WORKOUT_PLANS.md](WORKOUT_PLANS.md).
  - Equipment toggles: 3-Pair Dumbbells, Adjustable Bench, Fitness Bike, Floor/Mat, Barbell/Machines.
- **7-Day Workout Cards & Anatomical Form Guides (`exerciseGuides.ts`, `ExerciseDemoVisual.tsx`):**
  - Day switcher (`Mon`–`Sun`), 2-frame anatomical form illustrations, exercise descriptions, and expandable **`HOW TO DO IT (3 STEPS)`** (`SHOW` / `HIDE`).
- **Interactive Workout Drawer (`InteractiveWorkoutDrawer.tsx`):**
  - **Strength Mode:** Individual `Set 1..N` cards with `kg` (default `10 kg`), `reps`, `+ Log Set` button, live **Rest Timer** (`60s`, `90s`, `120s`, `+ 15s`, `Skip`), and `Complete Workout` gated until all sets are logged.
  - **Cardio Mode:** Live **Cardio Countdown Timer** (`Start` / `Pause` / `Resume` / `Reset`) with background/lock-screen timer support (`backgroundTimerService.ts` + `@capacitor/local-notifications`) and completion gated behind finishing the target duration.
- **Interactive Set Logger & Persistence:** Quick-log sets directly from cards (default `10 kg`), with `liveSets` persisted per user across page refreshes (`localStorage` + user-scoped storage).
- **Cardio & Conditioning Logger (`cardio-logger-card`):** Activity selector (Stationary Bike, Walk, Run, HIIT, Jump Rope, Floor Cardio), duration, intensity (`Low`, `Moderate`, `High`), optional distance, estimated kcal, and built-in **Cardio Countdown Timer** (`Start Timer` / `Pause` / `Reset`) gating `Log Cardio Session`.
- **Completed Workout History & Remove:** Displays logged sessions with total sets/volume and a one-click **Remove** button.
- **Nutrition & AI Meal Planner (`aiMealGenerator.ts`):** Daily calorie/macro targets, meal logger, and generated daily meal plans; plus floating daily plan widget (`FloatingDailyPlanWidget.tsx`).

### 3.4 Unified Operations, Productivity, Learning & Life Admin (`UnifiedOperationsWorkspace.tsx`)
- **Productivity (`ProductivityWorkspace.tsx`):** Deep-work / daily agenda, task execution, and time-blocked schedules.
- **Learning & Career (`LearningWorkspace.tsx`):** Skill tracking and career progression workflows.
- **Life Administration (`LifeAdminWorkspace.tsx`):** Essential documents, renewals, and life-admin checklists.
- **Community & Gamification (`CommunityWorkspace.tsx`, `MasteryXpToast.tsx`):** XP progression and community milestones.

### 3.5 Admin & Telemetry (`ApplicationAdminWorkspace.tsx`, `SuperAdminDashboard.tsx`)
- Super-admin controls, system health, and client error telemetry (`errorTelemetry.ts`).

---

## 4. AI Capabilities (In-App Copilot & Quantrix Local AI)

- **In-App AI Copilot (`AiWealthCopilot.tsx`, `FloatingAiChatWidget.tsx`, `aiActionParser.ts`, `aiTradeParser.ts`, `quantrixEngine.ts`, `aiService.ts`):**
  - Natural-language Q&A over live financial, wellness, and task data, bill/statement parsing, trade parsing, and personalized fitness/meal generation.
- **Quantrix Local Custom AI Workspace (`scripts/local-ai-chat.mjs`, `scripts/agent-runtime.mjs`, `scripts/agent-permissions.mjs`, `scripts/local-chat-store.mjs`):**
  - Connects to local Ollama (`http://127.0.0.1:11434`) using custom model **`qwen2.5-coder-4gb:latest`** (`qwen2.5-coder:3b`, `Q4_K_M`, `num_ctx: 16384`, `temperature: 0.2`, native tool-calling `AGENT_TOOLS`).
  - Full configuration & Modelfile details are in [quantrix-share-kit/OLLAMA_CONFIG.md](quantrix-share-kit/OLLAMA_CONFIG.md).

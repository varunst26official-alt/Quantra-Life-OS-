# Quantra Architecture Audit & Phase 0 Implementation Plan

**Generated:** 2026-12-13  
**Scope:** `c:\Users\Admin\Downloads\quantra-standalone` (React + TypeScript + Vite + Capacitor Android, offline-first)  
**Purpose:** Phase 0 Architecture Audit required before Phase 1–9 implementation of the Quantra Hybrid Adaptive Intelligence + App-Specialized Copilot Master Plan.

---

## 1. Runtime, Packages & Build Inventory

| Layer | Technology / Version | Notes |
|---|---|---|
| Frontend | React `^19.3.1`, TypeScript `~6.0.3`, Vite `^8.3.4` | Path alias `@/` -> `./src` |
| State Management | Zustand `^5.0.16`, TanStack Query `^5.105.0` | Domain stores in `src/stores/` |
| Mobile Runtime | Capacitor `^8.5.3` (`@capacitor/core`, `@capacitor/android`, `@capacitor/ios`, `@capacitor/app`, `@capacitor/local-notifications`) | `appId: app.quantra.standalone`, `webDir: dist` (`capacitor.config.ts`) |
| Local Vision / ML | `onnxruntime-web` `^1.31.1` | WASM/JS assets in `public/ort/` |
| Local OCR | `tesseract.js` `^7.0.0` | Offline worker + `eng.traineddata.gz` (~2.9 MB) in `public/tesseract/` |
| PDF Extraction | `pdfjs-dist` `^3.11.174` | `public/pdf.worker.min.js` |
| Validation / Lint / E2E | `zod` `^4.6.7`, `oxlint` `^1.88.0`, `@playwright/test` `^1.64.1` | `npm run build`, `npm run lint`, `npm run test:e2e` |

---

## 2. Current Modules, Navigation & Persistence

### 2.1 Sections & Workspaces (`src/App.tsx`, `src/types/lifeos.ts`)
- `overview` (`LifeOverviewWorkspace`) — cross-module progress, insights, recent activities via `overviewAggregator.ts`
- `finance` (`FinanceWorkspace`) — sub-tabs: `summary`, `bank-statements`, `calendar`, `holdings`, `commitments`, `debts`, `insurance`, `health`, `ledger`, `goals`
- `wellness` (`WellnessWorkspace`) — workout split (`AdaptiveBlueprintModal`, `InteractiveWorkoutDrawer`), meal logging, food vision, nutrition label OCR, water tracking
- `productivity`, `learning`, `lifeadmin` (`UnifiedOperationsWorkspace`) — tasks, habits, focus timer, learning items/books, documents, emergency info, admin checklists
- `community`, `appadmin` (`ApplicationAdminWorkspace`)

### 2.2 Stores & Local Persistence
- **Stores:** `authStore.ts`, `financeStore.ts`, `lifeosStore.ts`, `masteryStore.ts`, `preferencesStore.ts`, `tourStore.ts`.
- **Persistence (`userStorage.ts`, `localVaultService.ts`, `vaultCrypto.ts`):**
  - Scoped per user (`lifeos_usr_<email_or_id>`).
  - Mirrors `financeState` and `lifeosState` to `localStorage` for fast synchronous hydration.
  - Primary native storage on Android via Capacitor `LocalVault` plugin (`writeVault`, `readVault`, `deleteVault`, `statVault`, `exportBackup`, `listVaults`).
  - Optional encrypted Google Drive vault sync (`googleDriveStorage.ts`) and optional `QUANTRA_CLOUD` sync (`apiClient.ts`) gated by `preferencesStore.storageMode`.
  - **Gap:** No dedicated tables/stores yet for `AdaptiveProfile`, `AdaptiveParameter`, `Recommendation`, `RecommendationFeedback`, `IntelligenceEvent`, `CopilotAction`, `CopilotConfirmation`, `CapabilityExecutionAudit`, or `ModelManifest`.

---

## 3. Existing Local AI & Adaptive Services — Baseline Report

### 3.1 `quantra-food-classifier.onnx` + `quantra-food-labels.json` + `foodVisionService.ts`
- **Model:** ConvNeXt-Tiny INT8 (`public/models/quantra-food-classifier.onnx`, ~28.5 MB) + `public/models/quantra-food-labels.json` (39 classes).
- **Documented Training Sources:** `rajistics/indian_food_images`, `bharat-raghunathan/indian-foods-dataset`, Wikimedia Commons, `ethz/food101` (1,858 train / 582 val samples).
- **Recorded Metrics in `quantra-food-labels.json`:** `valTop1Accuracy = 82.82%`, `valTop3Accuracy = 91.07%`, `southIndianTop1Accuracy = 80.0%`, `southIndianTop3Accuracy = 90.83%`.
- **Gaps:** License/redistribution manifest not yet formalized in `ml/datasets/manifests/`; no user correction feedback loop persisted to adaptive preferences; single-image weight estimation remains heuristic (`defaultGrams`).

### 3.2 `nutritionLabelParser.ts` + `public/tesseract/`
- **Runtime:** Offline Tesseract.js v7 + `eng.traineddata.gz` (~2.9 MB).
- **Strengths:** Deterministic normalization of common OCR artifacts (`kca1` -> `kcal`, `11.259` -> `11.25g`), per-100g & per-serving arithmetic via `nutritionService.ts`.
- **Gaps:** Overall `HIGH`/`MEDIUM`/`LOW` confidence only (no per-field confidence); no structured OCR benchmark report on curved/glare Indian packaging.

### 3.3 `quantra-txn-classifier.json` + `localTxnClassifier.ts`
- **Model:** Character (3–5 n-gram) + Word (1–2 n-gram) TF-IDF (6,000-feature vocab) + Multinomial Logistic Regression (`public/models/quantra-txn-classifier.json`, **685.0 KB**, 13 classes).
- **Training Sources:** `Karthik-Eswar/indian-transaction-categorization-synthetic` (970 rows), `Sumeetgpt/indian-transaction-categorization-synthetic` (970 rows), and augmented Indian UPI/Bank/SMS/GPay corpus (4,976 rows) -> 5,906 unique rows (4,729 train / 1,177 val).
- **Measured Baseline:**
  - Held-out validation accuracy: **99.07%** (1,177 samples; HuggingFace subset: **95.63%** on 183 rows; augmented subset: **99.70%** on 994 rows).
  - Real-world Indian UPI/Bank/SMS benchmark (`tests/txn-classifier-benchmark.mjs`): **63/64 (98.44%)**.
  - Wired into `bankStatementService.ts`, `gpayStatementService.ts`, and `smsParserService.ts`.
- **Gaps:** Formal dataset license manifest needed for `Karthik-Eswar` & `Sumeetgpt` HuggingFace datasets; 1 benchmark miss (`uber.pay@axisbank` without `uber` word boundary token); user merchant-correction feedback not yet persisted to `AdaptiveProfile`.

### 3.4 `adaptiveLifeEngine.ts` + `workoutCoachEngine.ts` + `exerciseGuides.ts`
- **Capabilities:** Mifflin-St Jeor BMR/TDEE, macro partitioning, 4 workout styles (`HOME_GYM`, `COMMERCIAL_GYM`, `BODYWEIGHT_FLOOR`, `CARDIO_CONDITIONING`), equipment filtering, experience-level scaling, `WorkoutFeedback` adaptation (`pain`, `too_hard`, `too_easy`), and `validateWorkoutPlan()` safety checks.
- **Measured Baseline (`tests/workout-coach-validation.mjs`):** **11/11 tests passed** (4 styles x 3 levels x days 2..7 x durations 20..60).
- **Gaps:** Feedback only stores `lastWorkoutFeedback` (single snapshot) rather than longitudinal `AdaptiveParameter` history; no nutrition adherence adaptation or finance/productivity/learning/life-admin adaptive engines yet.

### 3.5 `quantrixEngine.ts` + `aiActionParser.ts` + `aiTradeParser.ts` + `FloatingAiChatWidget.tsx`
- **Capabilities:** Grounded in live Zustand stores (`useFinanceStore`, `useLifeOSStore`, `useMasteryStore`); supports staged `ACTION_SLIP` confirmations for `CREATE_TASK`, `TOGGLE_TASK`, `LOG_WATER`, `LOG_WORKOUT`, `LOG_MEAL`, `DAILY_BRIEF`, and `TRADE`/`EXPENSE`/`INCOME`/`SIP`.
- **Gaps vs. Master Plan:**
  - Single-turn regex/keyword matching only; no persistent multi-conversation store or follow-up context resolution ("What about last month?", "Make it 1000 instead").
  - No typed `CapabilityRegistry` with Zod input validation, idempotency keys, or `CapabilityExecutionAudit`.
  - Missing write/read capabilities for budgets, goals, debts, recurring bills, workout plan adaptation, meal/label/photo upload in chat, habits, focus sessions, learning items, and life-admin reminders.
  - Currently stages `TRADE` actions (`BUY`/`SELL` stocks) — Master Plan Section 9.2 specifies: *"No financial trades, payments, transfers or brokerage actions"* (only portfolio/investment record retrieval, unless explicitly scoped as local paper/portfolio logging; requires policy alignment).
  - `FloatingAiChatWidget.tsx` is a floating modal rather than a full WhatsApp-style persistent multi-thread Copilot workspace with attachment cards and navigation links.

---

## 4. Existing-to-Target Service Mapping

| Master Plan Target | Existing Asset(s) to Reuse / Evolve | Action |
|---|---|---|
| `src/intelligence/core/` & `events/` | `adaptiveLifeEngine.ts`, `overviewAggregator.ts` | Add `AppEventBus`, `IntelligenceCoordinator`, `RecommendationManager` |
| `src/intelligence/adaptive/` & `storage/` | `userStorage.ts`, `localVaultService.ts` | Add `AdaptiveProfileService`, `FeedbackLearningService`, `BaselineCalculator` persisted inside `QuantraVaultPayload` |
| `src/intelligence/engines/fitness/` | `adaptiveLifeEngine.ts`, `workoutCoachEngine.ts`, `exerciseGuides.ts` | Wrap & extend with longitudinal session/feedback adaptation |
| `src/intelligence/engines/nutrition/` | `nutritionService.ts`, `foodVisionService.ts`, `nutritionLabelParser.ts` | Add adherence analysis, portion preference learning, correction feedback |
| `src/intelligence/engines/finance/` | `financeCalculations.ts`, `localTxnClassifier.ts`, `bankStatementService.ts`, `gpayStatementService.ts` | Add spending baselines, recurring detection, anomaly flags, cash-flow trends |
| `src/intelligence/engines/productivity|learning|life/` | `lifeosStore.ts`, `overviewAggregator.ts` | Add completion baselines, spaced repetition, obligation/reminder intelligence |
| `src/intelligence/models/` | `foodVisionService.ts`, `localTxnClassifier.ts` | Add `ModelRegistry` & `ModelManifest` metadata |
| `src/copilot/core/` & `nlu/` | `quantrixEngine.ts`, `aiActionParser.ts`, `aiTradeParser.ts` | Evolve `quantrixEngine.ts` into `CopilotCoordinator` + `IntentRecognizer` + `ContextManager` |
| `src/copilot/capabilities/` | `useFinanceStore`, `useLifeOSStore`, `useMasteryStore` | Typed `CapabilityRegistry` calling existing store/service handlers with `zod` validation & idempotency |
| `src/copilot/ui/` | `FloatingAiChatWidget.tsx`, `FormattedMessageContent.tsx` | Evolve into WhatsApp-style `CopilotWorkspace` with attachments, action/confirmation cards, and deep links |

---

## 5. Existing Test Inventory & Baseline Results

Verified in this audit:
- `npx tsc --noEmit`: **PASS** (0 errors)
- `node --experimental-strip-types tests/txn-classifier-benchmark.mjs`: **PASS** (63/64 = **98.44%**, held-out val = **99.07%**)
- `node tests/workout-coach-validation.mjs`: **PASS** (11/11 tests)
- `node tests/overview-aggregator-validation.mjs`: **FAIL (pre-existing)** — imports `../node_modules/.tmp-overview-agg.mjs` which is generated by a separate pre-build step not in `package.json` scripts.
- Additional test suites in `tests/`: `ai-accuracy-benchmark.mjs`, `finance-and-nutrition-validation.mjs`, `nutrition-label-parser.test.mjs`, and 27 Playwright E2E specs (`*.spec.ts`).

---

## 6. Key Risks & Mitigations

1. **Dual-source-of-truth risk:** Never duplicate `financeCalculations.ts`, `nutritionService.ts`, or `workoutCoachEngine.ts`. All Copilot capabilities must call the exact store/service methods used by the UI.
2. **Storage & Vault migration risk:** `QuantraVaultPayload` (`schemaVersion: 1`) is synced to `localStorage`, Android `LocalVault`, and Google Drive. New `intelligence` and `copilot` state must be added as optional backwards-compatible fields (`schemaVersion: 2` or optional v1 extensions) so existing vaults load cleanly.
3. **Android WebView memory & APK size:** `quantra-food-classifier.onnx` (28.5 MB) + ORT WASM + Tesseract already make the bundle heavy. Keep models lazy-loaded, reuse sessions, and avoid adding heavy LLMs unless benchmarked on low-RAM Android.
4. **Dataset licensing:** Formalize `ml/datasets/manifests/*.json` before any new model training; verify `Karthik-Eswar`, `Sumeetgpt`, `rajistics`, and `food-101` licenses.
5. **Pre-existing `.tmp-*.mjs` test harness:** Update or add npm scripts so unit/benchmark tests run directly via `node --experimental-strip-types` without brittle `.tmp-*.mjs` artifacts.

---

## 7. Phased Implementation Backlog (Next Steps)

- **Phase 1 (Shared Intelligence Foundation):** Typed `AppEventBus`, `AdaptiveProfile` & `Recommendation` schemas, `ModelRegistry`, `IntelligenceRepository` integrated into `userStorage.ts` / `QuantraVaultPayload`.
- **Phase 2 (Adaptive Fitness & Nutrition):** Longitudinal workout feedback adaptation, food classification correction history, nutrition adherence & macro gap insights.
- **Phase 3 (Adaptive Finance):** Personal category baselines, recurring payment detection, budget adherence, explainable anomaly flags using `financeCalculations.ts`.
- **Phase 4 (Adaptive Productivity, Learning & Life):** Task duration/completion baselines, spaced repetition revision scheduling, non-duplicate obligation reminders.
- **Phase 5 (Copilot UI & Conversation Persistence):** WhatsApp-style multi-conversation UI, persistent message history, attachment support (food photo, nutrition label, statement), follow-up context.
- **Phase 6 (Copilot NLU & Capability Framework):** Typed `CapabilityRegistry`, `zod` input validation, `ConfirmationManager` (immutable bound proposals + expiry), `IdempotencyManager`, `ActionAuditService`.
- **Phase 7 (Full Module Integration):** Wire read/write capabilities across Finance, Fitness, Nutrition, Productivity, Learning, Life Admin, and Overview + cross-check tests with normal UI.
- **Phase 8–9 (Dataset Manifests, Model Evaluation & Production Hardening):** License manifests, locked test benchmarks, Android profiling, offline/recovery E2E tests.

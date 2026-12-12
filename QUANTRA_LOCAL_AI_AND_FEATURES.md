# Quantra Life OS — Local AI Models & AI-Powered Features

Quantra is built with a **100% On-Device, Offline-First AI Architecture**. All vision, OCR, transaction classification, and personal assistant reasoning run directly inside the browser and Android Capacitor APK—without external LLM API keys, cloud inference servers, or user data leaving the device.

---

## 1. Local On-Device AI Models

### 1.1 Food Vision Classifier (`quantra-food-classifier.onnx`)
- **Model File:** `public/models/quantra-food-classifier.onnx` (~28.5 MB, INT8 quantized ConvNeXt-Tiny)
- **Labels:** `public/models/quantra-food-labels.json` (32 food classes)
- **Runtime:** `onnxruntime-web` with WebAssembly (`public/ort/`)
- **Service:** `src/services/foodVisionService.ts`
- **Training Coverage:** Fine-tuned on Indian & South Indian food datasets (`rajistics/indian_food_images` + `ethz/food101` + Tamil Nadu dish coverage including idli, dosa, pongal, sambar, biryani, chapati, vada, meals, etc.).
- **How It Works:**
  1. Compresses & center-crops the uploaded/captured food image on an HTML5 `<canvas>` (`224×224`, ImageNet RGB normalization).
  2. Runs ONNX inference locally inside WebAssembly.
  3. Maps predicted food classes to verified per-100g nutrition profiles (`calories`, `proteinGrams`, `carbsGrams`, `fatGrams`, `fiberGrams`) using deterministic `calculateFromPer100g()` math.
  4. Presents predictions as **Estimated** items so the user can verify or adjust grams/servings before saving to the daily food log.

### 1.2 On-Device Nutrition Label OCR Engine (`tesseract.js`)
- **Local Assets:** `public/tesseract/worker.min.js`, `tesseract-core-lstm.wasm(.js)`, `tesseract-core-simd-lstm.wasm(.js)`, and `eng.traineddata.gz`
- **Service:** `src/services/nutritionLabelParser.ts`
- **How It Works:**
  1. `<canvas>` preprocessing (2× upscale, grayscale conversion, contrast stretching) to handle curved or glossy Indian snack packets.
  2. Dual-pass local Tesseract OCR (`PSM.SINGLE_BLOCK` + `PSM.SPARSE_TEXT` fallback).
  3. Deterministic table parser extracts **Serving Size (g)**, **Servings per Pack**, **Per 100g**, and **Per Serving** macros, filters out `%RDA` columns, and computes Per-Serving calories/macros deterministically (`Per 100g × Serving Size / 100`).
  4. Optional barcode field caches the verified label locally (`saveCustomBarcodeProduct`) so future barcode scans resolve offline instantly.

### 1.3 Local Transaction Categorizer (`quantra-txn-classifier.json`)
- **Model File:** `public/models/quantra-txn-classifier.json` (~685 KB)
- **Service:** `src/services/localTxnClassifier.ts` (wired into `bankStatementService.ts`, `gpayStatementService.ts`, `smsParserService.ts`)
- **Architecture:** Character (3–5 n-gram) + Word (1–2 n-gram) TF-IDF (6,000-feature vocabulary) + L2-regularized Multinomial Logistic Regression trained on 5,906 unique rows across 13 classes (`Karthik-Eswar/indian-transaction-categorization-synthetic`, `Sumeetgpt/indian-transaction-categorization-synthetic`, and augmented Indian UPI/Bank/SMS/GPay corpus).
- **Verified Accuracy:** **99.07%** held-out validation accuracy (1,177 samples) and **98.44%** (63/64) on the real-world Indian UPI/Bank/GPay/PhonePe/Paytm/SMS benchmark.
- **Purpose:** Classifies Indian UPI & Bank Statement narrations (GPay, PhonePe, Paytm, HDFC, SBI, ICICI, Union Bank, Axis, Kotak) into Quantra `ExpenseCategory` buckets (`FOOD_DINING`, `HEALTHCARE_INSURANCE`, `TRAVEL_COMMUTE`, `UTILITIES_BILLS`, `SHOPPING_LIFESTYLE`, `EMI_LOANS`, `ENTERTAINMENT_SUBS`, `HOUSING_RENT`, `OTHER_EXPENSE`) plus `isSelfTransfer`, `isInvestment`, and `isIncome` flags 100% locally with deterministic keyword fallback.

---

## 2. AI-Powered & Smart Deterministic Features

### 2.1 Nutrition & Calorie Intelligence (`WellnessWorkspace.tsx`, `FoodScannerModal.tsx`)
- **Three-Way Food Entry:**
  1. **Scan Food Photo** — Local ONNX food recognition + editable portion verification.
  2. **Scan Barcode** — Live camera barcode scanner + multi-source lookup (World & India Open Food Facts, Open Products Facts, UPCitemdb, plus local user-verified cache) with deterministic per-100g / per-serving math.
  3. **Scan Nutrition Label** — On-device Tesseract OCR + deterministic per-serving calculator.
- **Servings Editor & Maintenance Calorie Deduction:** Edit the number of servings on any logged meal with proportional macro recalculation; remaining maintenance/target calories update immediately.
- **Water Goal Reminders & Custom Alert Audio:** Configurable hydration reminders (Android `LocalNotifications` + Web notifications) with selectable/custom-uploaded timer & notification sounds, volume control, and live preview (`src/utils/soundEffects.ts`, `src/services/waterReminderService.ts`).

### 2.2 Adaptive Fitness & Workout Coach (`adaptiveLifeEngine.ts`, `InteractiveWorkoutDrawer.tsx`)
- Generates 7-day personalized workout splits (Home Gym, Commercial Full Gym, Bodyweight/Floor, Cardio & Fat-Burn) based on user profile, equipment, and recovery feedback.
- Interactive workout drawer with per-set weight/reps cards, persistent in-progress set drafts, automatic rest countdown timer, cardio duration timer, and anatomical form guides (`ExerciseDemoVisual.tsx`).

### 2.3 Finance & Statement Intelligence (`SmartIngestionHubModal.tsx`, `gpayStatementService.ts`, `bankStatementService.ts`)
- **Password-Protected & Multi-Page PDF Extraction (`pdfExtractorService.ts`):** Safe `ArrayBuffer` cloning prevents detached-buffer errors on password retries; `(x, y)` coordinate-aware row reconstruction preserves bank table alignment.
- **UPI & Bank Statement Parsers:**
  - **Google Pay PDF/Text:** Extracts `Paid to`, `Received from`, `Self transfer to`, `UPI Transaction ID`, payment account/RuPay card, and reconciles `Sent`/`Received` against statement totals.
  - **PhonePe / Paytm / Bank PDFs & CSVs:** RFC-4180 quoted CSV/TSV parser + bank PDF parser with **Running Balance cross-validation** (`prevBalance ± amount ≈ currBalance`).
  - **Strong Data Validation & Deduplication:** Rejects summary/header/invalid rows, deselects self-transfers by default, and deduplicates by `UPI Transaction ID` and `(date, amount, merchant)` against existing ledger entries.
- **Quantrix AI Copilot (`quantrixEngine.ts`):** Conversational assistant grounded in live user data across Finance, Nutrition, Fitness, Tasks, and Mastery—supports natural-language task creation, hydration/meal queries, and trade/portfolio insights.
- **Explainable Financial Health Score (`financeCalculations.ts`):** 5-pillar deterministic scoring (Savings Rate, Emergency Runway, Debt-to-Income, Diversification, Insurance Coverage) with full calculation transparency.

### 2.4 Unified Overview Dashboard (`overviewAggregator.ts`)
- Aggregates live progress metrics, Today's Focus priorities, recent cross-module activity, and data-driven insights across Finance, Fitness, Nutrition, Productivity, Learning, and Life Administration without duplicating state.

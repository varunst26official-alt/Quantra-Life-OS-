# Quantra AI Model Training & Production Readiness Assessment

**Assessment Date:** 2026-12-13  
**Scope:** Independent technical & ML gap analysis of `c:\Users\Admin\Downloads\quantra-standalone`  
**Status:** **NOT YET PRODUCTION-GRADE AI** — Software integration, deterministic safety, and baseline transaction classification are complete, but independent real-world benchmarks, merchant-grouped splits, commercial dataset license sign-offs, food/OCR/Copilot NLU model upgrades, and on-device mobile profiling remain open.

---

## Executive Summary: What Is Trained vs. Pretrained vs. Rules-Based

| Component | Artifact / Service | Actual Nature | Current Measured Performance | Status |
|---|---|---|---|---|
| **Transaction Classifier** | `public/models/quantra-txn-classifier.json` (685.0 KB) | **Genuinely Trained (from scratch)** — Char (3–5) + Word (1–2) TF-IDF + Multinomial Logistic Regression (6,000 features, 13 classes) | Val split: **99.07% acc / 99.11% Macro-F1** (12.0% normalized-text overlap); Handcrafted benchmark: **98.44%** (63/64); Unseen merchant probe: **90.0%** (18/20) | Needs merchant-grouped split, locked real-world test set, & HF license audit |
| **Food Vision** | `public/models/quantra-food-classifier.onnx` (28.5 MB) | **Pre-existing Fine-Tuned Model** — ConvNeXt-Tiny INT8, 39 classes (`rajistics/indian_food_images`, `bharat-raghunathan`, Wikimedia, `ethz/food101`) | `valTop1Accuracy = 82.82%`, `valTop3Accuracy = 91.07%`, `southIndianTop1 = 80.0%` (per `quantra-food-labels.json`) | Below 95% Top-1 target; missing many Indian/regional dishes; portion/calorie estimation is static lookup (`defaultGrams`) |
| **Nutrition Label OCR** | `public/tesseract/eng.traineddata.gz` (2.9 MB) + `nutritionLabelParser.ts` | **Pretrained Off-the-Shelf OCR + Deterministic Regex/Arithmetic** | `4/4` synthetic text unit tests pass; **0 real-world image CER / numeric-field benchmarks** | Needs real-world Indian packaging image benchmark (glare, skew, curves, regional fonts) |
| **Adaptive Intelligence** | `src/intelligence/` + `adaptiveLifeEngine.ts` + `workoutCoachEngine.ts` | **100% Deterministic Algorithms & EWMA Baselines** (zero trained ML) | `11/11` workout validation tests pass; `7/7` intelligence unit tests pass | Needs longitudinal user-feedback evaluation & optional contextual bandit / calibration |
| **Quantra Copilot NLU** | `src/copilot/nlu/IntentRecognizer.ts` + `aiActionParser.ts` | **100% Rules-Based Regex & Keyword Routing** (zero trained ML) | `9/9` unit intent assertions pass; **no paraphrased/noisy NLU benchmark** | Needs compact trained intent/entity classifier (or local SLM evaluation) + multi-turn NLU benchmark |

---

## 1. Transaction Classifier Assessment

### 1.1 Dataset Quality, Deduplication & Leakage Audit
- **Sources:** `Karthik-Eswar/indian-transaction-categorization-synthetic` (970 rows), `Sumeetgpt/indian-transaction-categorization-synthetic` (970 rows; 787 overlap with Karthik-Eswar), and `indian_upi_bank_augmented.csv` (4,976 synthetic template rows) = **5,906 unique rows** across 13 classes.
- **Leakage Finding (Measured):** Reconstructing the exact 80/20 split (`4,729` train / `1,177` val) revealed **137 / 1,143 (12.0%) normalized-text overlap** between train and validation because `NUM_LONG` / `NUM` digit masking collapses random reference IDs in synthetic templates. Furthermore, identical merchant names (e.g., `Swiggy`, `TANGEDCO`) appear in both train and val under different bank wrappers.
- **Implication:** The **99.07%** validation accuracy measures *template-level* generalization, not *unseen-merchant* generalization.

### 1.2 Measured Per-Class Precision, Recall, Macro-F1 & Confusion Matrix (Val Split, n=1,177)

| Class | Precision | Recall | F1-Score | Support |
|---|---|---|---|---|
| `EDUCATION` | 100.00% | 100.00% | 100.00% | 91 |
| `EMI_LOANS` | 98.84% | 100.00% | 99.42% | 85 |
| `ENTERTAINMENT_SUBS` | 100.00% | 100.00% | 100.00% | 80 |
| `FOOD_DINING` | 97.87% | 98.92% | 98.40% | 93 |
| `HEALTHCARE_INSURANCE` | 100.00% | 98.15% | 99.07% | 108 |
| `HOUSING_RENT` | 100.00% | 100.00% | 100.00% | 72 |
| `INCOME_SALARY` | 96.84% | 98.92% | 97.87% | 93 |
| `INVESTMENT` | 96.70% | 100.00% | 98.32% | 88 |
| `OTHER_EXPENSE` | 100.00% | 100.00% | 100.00% | 85 |
| `SELF_TRANSFER` | 100.00% | 97.53% | 98.75% | 81 |
| `SHOPPING_LIFESTYLE` | 99.08% | 96.43% | 97.74% | 112 |
| `TRAVEL_COMMUTE` | 100.00% | 100.00% | 100.00% | 99 |
| `UTILITIES_BILLS` | 98.89% | 98.89% | 98.89% | 90 |
| **Overall / Macro** | **99.09%** | **98.99%** | **99.11%** | **1,177** |

**Non-zero off-diagonal confusions (11 total out of 1,177):**
- `HEALTHCARE_INSURANCE -> INVESTMENT`: 2
- `SHOPPING_LIFESTYLE -> INCOME_SALARY`: 2
- `FOOD_DINING -> SHOPPING_LIFESTYLE`: 1
- `INCOME_SALARY -> EMI_LOANS`: 1
- `SELF_TRANSFER -> INCOME_SALARY`: 1
- `SELF_TRANSFER -> INVESTMENT`: 1
- `SHOPPING_LIFESTYLE -> FOOD_DINING`: 1
- `SHOPPING_LIFESTYLE -> UTILITIES_BILLS`: 1
- `UTILITIES_BILLS -> FOOD_DINING`: 1

### 1.3 Independent Unseen-Data Evaluation
- **64-case Indian UPI/Bank/SMS benchmark (`tests/txn-classifier-benchmark.mjs`):** **63/64 (98.44%)**. Missed `Dear Customer A/c XX892 debited towards VPA uber.pay@axisbank` (`OTHER_EXPENSE` @ 49% conf instead of `TRAVEL_COMMUTE`).
- **20-case Unseen Regional Merchant Probe (merchants completely absent from training):** **18/20 (90.0%)**.
  - Misses: `Paid to Aavin Milk Booth` -> `EDUCATION` (63% conf); `Paid to Sangeetha Mobiles` -> `FOOD_DINING` (92% conf, due to `Sangeetha Veg Restaurant` in training).
- **Gap Action Required:**
  1. Re-split `combined_indian_txns.csv` by **merchant group** (zero merchant overlap between train, val, and locked test).
  2. Add confidence-based abstention threshold (e.g., `< 65%` -> flag for user review / fallback).
  3. Collect an anonymized, consented real-user bank/UPI test set (`n >= 500`) to validate true real-world Macro-F1.

---

## 2. Food Vision Assessment

### 2.1 Sufficiency of Existing 39-Class Model
- Current `quantra-food-classifier.onnx` covers **39 classes** with `82.82%` Top-1 / `91.07%` Top-3 (`80.0%` South Indian Top-1).
- **Missing high-frequency Indian categories:** Poha, Khichdi, Paratha (Aloo/Paneer), Rajma Chawal, Kadhi Chawal, Palak Paneer, Tandoori Chicken, Fish Curry, Rasam, Kootu, Poriyal, Avial, Pongal (sweet vs ven), Puttu, Idiyappam, Paniyaram, Filter Coffee, Lassi, Buttermilk, Pakora/Bajji variants, Thali (mixed multi-item plates).

### 2.2 Commercially Usable Dataset Candidates (To Audit Before Training)
- `SohlHealth/enhanced-indian-food-classification` (43 classes, mirror lists CC BY 4.0 — verify canonical source).
- `Food-101` (`ethz/food101`) — verify commercial redistribution terms before bundling.
- **Open Food Facts** (ODbL database + varying image licenses) & **USDA FoodData Central** (public domain nutrition reference).
- **Custom consented phone-photo corpus** for Tamil Nadu / South Indian home-cooked meals & thalis.

### 2.3 Fine-Tuning & Portion/Calorie Separation Plan
- **Classification Architecture:** Fine-tune **ConvNeXt-Tiny** or **MobileNetV4-Conv-Medium** (INT8 quantized ONNX, `< 30 MB`) on 65–80 Indian + global classes using `train/val/test` split grouped by image source/photographer.
- **Portion & Calorie Separation:** Single-image classification **cannot** reliably measure mass (grams). Keep food identity (ML) separate from portion mass (user-editable serving/gram slider + utensil reference presets) and nutrition lookup (verified per-100g database in `nutritionService.ts`).

---

## 3. Nutrition OCR Assessment

- **Current State:** Uses stock Tesseract.js v7 (`eng.traineddata.gz`) + deterministic regex parser (`nutritionLabelParser.ts`). Only tested on 4 clean/synthetic text fixtures (`4/4` pass).
- **Missing Measurements:** Zero measured **Character Error Rate (CER)**, **Word Error Rate (WER)**, or **Numeric-Field Exact Accuracy** on real camera photos of Indian food packets (curved surfaces, glossy glare, low light, multi-column `%RDA` tables, multilingual headers).
- **Fine-Tuning Need:** Do **not** fine-tune Tesseract weights until a real-world benchmark (`n >= 150` Indian nutrition label photos) is measured. Often, deterministic image preprocessing (deskew, adaptive thresholding, ROI table cropping) + field-level confidence scoring improves numeric accuracy more than retraining OCR.

---

## 4. Adaptive Intelligence Assessment

- **Current State:** 100% deterministic EWMA baselines (`AdaptiveProfileService`), rule-based progression (`workoutCoachEngine.ts`), and threshold alerts (`FinanceIntelligenceEngine`, `NutritionIntelligenceEngine`). **Zero trained ML.**
- **ML Opportunities (Once Consented Longitudinal Data Exists):**
  - Personalized **food-label prior re-ranking** (using `foodCorrections` + meal-time context).
  - Personalized **merchant-to-category adaptation** (combining `merchantOverrides` + `quantra-txn-classifier.json` probabilities).
  - **Calibrated anomaly & adherence forecasting** (regression / contextual bandits once `>= 30` days of verified user logs exist).
- **Measurable Evaluation Design:** Compare adaptive recommendations vs. non-adaptive static baseline on: (1) recommendation acceptance rate, (2) override/rejection rate, (3) 30-day macro/workout adherence delta, and (4) zero safety violations (e.g., never progressing load when `painFlag === true`).

---

## 5. Quantra Copilot Assessment

- **Current NLU:** **100% rules-based** (`IntentRecognizer.ts` regex/keyword matching + `parseSystemActionIntent`). It is **not** a trained ML/NLU model.
- **Multi-Turn & Paraphrase Gaps:** Handles exact/patterned phrasing and single-step `lastCapabilityId` follow-ups, but fails on unseen paraphrases, typos, Indian-English colloquialisms, and multi-intent compound sentences.
- **Recommended Mobile NLU Architecture:**
  1. **Tier 1 (Immediate, `< 2 MB`):** Train a compact **Character+Word TF-IDF / MiniLM-quantized Intent Classifier + CRF/BiLSTM Slot Extractor** on synthetic + paraphrased Quantra capability utterances (20+ intents, hard negatives, out-of-scope rejection).
  2. **Tier 2 (Optional Evaluation Only):** Evaluate **Qwen2.5-0.5B-Instruct (INT4)** or **SmolLM2-360M-Instruct (INT4)** via ONNX Runtime / MLC only if Tier 1 fails on complex multi-turn reasoning and if RAM (`< 450 MB` peak), latency (`< 600 ms`), and APK size budgets pass on a 4 GB RAM Android device.

---

## 6. Model Cards

### Model Card 1: `quantra-txn-classifier`
- **Version:** `1.0.0` | **Artifact:** `public/models/quantra-txn-classifier.json` (685.0 KB)
- **Architecture:** Char (3–5) + Word (1–2) TF-IDF (6,000 features) + Multinomial Logistic Regression
- **Datasets:** `Karthik-Eswar/indian-transaction-categorization-synthetic`, `Sumeetgpt/indian-transaction-categorization-synthetic`, Quantra synthetic UPI/bank corpus (5,906 rows)
- **Licenses:** First-party synthetic approved; HuggingFace datasets `pending-commercial-license-audit`
- **Benchmarks:** Val split `99.07%` (with 12% normalized overlap); 64-case benchmark `98.44%`; 20-case unseen merchant probe `90.0%`

### Model Card 2: `quantra-food-classifier`
- **Version:** `2.0.0` | **Artifact:** `public/models/quantra-food-classifier.onnx` (28.5 MB)
- **Architecture:** ConvNeXt-Tiny INT8 (39 classes)
- **Datasets:** `rajistics/indian_food_images`, `bharat-raghunathan/indian-foods-dataset`, Wikimedia Commons, `ethz/food101`
- **Licenses:** `pending-commercial-license-audit`
- **Benchmarks:** `valTop1 = 82.82%`, `valTop3 = 91.07%`, `southIndianTop1 = 80.0%` (per `quantra-food-labels.json`); portion/calorie accuracy unmeasured

### Model Card 3: `quantra-nutrition-ocr`
- **Version:** `7.0.0` | **Artifact:** `public/tesseract/eng.traineddata.gz` (2.9 MB)
- **Architecture:** Tesseract.js v7 LSTM OCR + deterministic `nutritionLabelParser.ts`
- **License:** Apache-2.0 (`tessdata_fast`)
- **Benchmarks:** `4/4` text-fixture parser tests; real-world image CER/numeric-field accuracy **unmeasured**

### Model Card 4: `quantra-adaptive-intelligence`
- **Version:** `1.0.0` | **Type:** Deterministic EWMA + Rule-Constrained Engines (`src/intelligence/`)
- **Benchmarks:** `11/11` workout validation tests, `7/7` intelligence unit tests; longitudinal user-outcome A/B evaluation **not yet run**

### Model Card 5: `quantra-copilot-nlu`
- **Version:** `1.0.0` | **Type:** Rules-based `IntentRecognizer.ts` + Zod `CapabilityRegistry` (`src/copilot/`)
- **Benchmarks:** `9/9` unit intent assertions, `3/3` UI cross-check tests; held-out paraphrase/typo NLU benchmark **not yet run**

---

## 7. Training & Evaluation Roadmap to Production-Grade AI

1. **Stage A — Governance & Locked Test Sets (1–2 weeks):**
   - Complete commercial license audit for all HuggingFace/Food-101 datasets.
   - Build locked, unseen real-world evaluation sets: `txn-locked-real.csv` (merchant-grouped, `n >= 500`), `food-real-phone.parquet` (`n >= 500`), `ocr-indian-labels.parquet` (`n >= 150`), `copilot-nlu-paraphrases.json` (`n >= 400`).
2. **Stage B — Transaction Classifier v2:**
   - Retrain with merchant-grouped splits + confidence abstention (`< 0.65`) + personal `merchantOverrides` fusion. Gate: `>= 93%` Macro-F1 on unseen merchants.
3. **Stage C — Copilot NLU Classifier v1:**
   - Train compact TF-IDF/MiniLM intent + slot model on Quantra capability paraphrases + hard negatives. Gate: `>= 93%` intent Macro-F1 & `>= 95%` out-of-scope rejection.
4. **Stage D — Nutrition OCR & Food Vision v3:**
   - Measure baseline CER/numeric-field accuracy on `ocr-indian-labels`; add image deskew/ROI preprocessing.
   - Fine-tune Food Vision on 65–80 approved Indian/regional classes; benchmark INT8 ONNX on target Android hardware.
5. **Stage E — Mobile Profiling & Rollback Verification:**
   - Measure cold load, warm latency, peak RAM, and battery on low/mid/high-tier Android devices; verify `ModelRegistry` version rollback.

---

## 8. Production Deployment Acceptance Criteria Checklist

- [ ] **Transaction model independently validated** on a merchant-grouped, unseen real-world Indian UPI/bank test set (`>= 93%` Macro-F1) with commercial licenses cleared.
- [ ] **Food recognition model improved and independently evaluated** on an expanded Indian/regional test set (`>= 90%` Top-1 / `>= 95%` Top-3) with cleared licenses.
- [ ] **Portion and calorie estimation validated separately** against weighed reference meals (reporting MAE in grams & kcal).
- [ ] **OCR tested against a diverse real-world dataset** (`n >= 150` real Indian label photos) reporting CER and exact numeric-field accuracy.
- [ ] **Specialized Copilot NLU model trained, evaluated, and deployed** on paraphrases, typos, multi-turn context, and out-of-scope rejection.
- [ ] **Personalization tested with longitudinal user feedback** comparing adaptive vs. non-adaptive baseline outcomes.
- [ ] **All models optimized and benchmarked on target mobile devices** (cold start, warm latency, peak RAM, APK size).
- [x] **Privacy, model versioning, and rollback foundations implemented** (`localVaultService.ts`, `ModelRegistry.ts`, `IntelligenceRepository.ts`, `ActionAuditService.ts` — awaiting final Android E2E rollback drill).

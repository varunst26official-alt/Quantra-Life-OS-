# Quantra AI Model Architecture

Quantra uses a **coordinated, specialized local AI ecosystem** rather than a single monolithic model:

1. **Finance (`quantra-txn-classifier.json`, 800.6 KB):** Char (3–5) + Word (1–2) TF-IDF (7,000 features) + Multinomial Logistic Regression (`T=1.200`, abstain `< 0.55`) -> `localTxnClassifier.ts` -> wired into `bankStatementService.ts`, `gpayStatementService.ts`, `smsParserService.ts`.
2. **Food Vision (`quantra-food-classifier.onnx`, 28.5 MB):** ConvNeXt-Tiny INT8 (39 classes) via `onnxruntime-web` (`foodVisionService.ts`) + separate `PortionAndNutritionEstimator.ts` (`isEstimated: true`, `+/-25%` portion range, user correction lookup).
3. **Nutrition OCR (`eng.traineddata.gz`, 2.9 MB):** Tesseract.js v7 + deterministic `nutritionLabelParser.ts` + `nutritionService.ts`.
4. **Adaptive Domain Engines (`src/intelligence/`):** `AppEventBus` -> `AdaptiveProfileService` (EWMA) + `FeedbackLearningService` -> 6 domain engines -> `RecommendationManager` (reason + evidence required).
5. **Copilot (`src/copilot/`):** `IntentRecognizer.ts` (deterministic slots + OOD guardrail + `LocalNluModel.ts` `quantra-copilot-nlu.json` 519.0 KB) -> Zod `CapabilityRegistry` -> `ConfirmationManager` + `IdempotencyManager` -> `CapabilityExecutor` -> `ActionAuditService`.

# Model Card: `quantra-adaptive-intelligence` (v1.0.0)

- **Model ID:** `quantra-adaptive-intelligence`
- **Version:** `1.0.0` (Status: **Validated Deterministic Engine**)
- **Architecture:** Per-user EWMA baselines (`AdaptiveProfileService`), rule-constrained progression (`workoutCoachEngine.ts`, `adaptiveLifeEngine.ts`), statistical outlier detection (`FinanceIntelligenceEngine`), and idempotent feedback learning (`FeedbackLearningService`, `RecommendationManager`).
- **Privacy & Control:** 100% local in `QuantraVaultPayload`; supports `setEnabled(false)` and `resetProfile()`.

## Measured Performance
- `tests/workout-coach-validation.mjs`: **11/11 (100%)** passing (including pain safety deloading).
- `tests/intelligence-and-copilot.test.mjs`: **7/7 (100%)** passing (EWMA updates, double-count prevention, evidence enforcement, vault round-trip).
- **Known Limitation:** Longitudinal A/B evaluation against a non-adaptive baseline requires real multi-week user activity logs.

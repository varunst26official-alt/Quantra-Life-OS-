# Quantra AI Production Readiness Checklist

Status as of **2026-12-13** (strictly honest, evidence-based):

- [x] **Transaction model independently validated** — `v2.0.0` trained with 0% merchant-group leakage (`90.43%` on `locked_unseen_indian_txns.csv`, `95.31%` on `txn-classifier-benchmark.mjs`); upstream HF commercial license audit still pending.
- [ ] **Food recognition model improved and independently evaluated** — Preserved `v2.0.0` (`82.82%` Top-1); requires cleared Indian/regional image datasets & GPU fine-tuning to reach `>= 90%`.
- [x] **Portion and calorie estimation separated & validated** — `PortionAndNutritionEstimator.ts` separates identity from portion mass, enforces `isEstimated: true` uncertainty ranges, and passes `tests/food-and-portion-eval.test.mjs`.
- [ ] **OCR tested against a diverse real-world image dataset** — Parser passes `4/4` text-fixture tests; real Indian packaging photo CER/numeric benchmark (`n >= 150`) still needed.
- [x] **Copilot hybrid NLU trained, evaluated & integrated** — `quantra-copilot-nlu.json` (`v1.0.0`, 519 KB) + `IntentRecognizer.ts` + Zod `CapabilityRegistry` passes `14/14` NLU benchmark & `3/3` UI cross-check tests (future semantic embedding/SLM upgrade documented).
- [ ] **Personalization tested with longitudinal user feedback** — Unit/EWMA/safety tests pass (`7/7`), but multi-week live user A/B outcome data is not yet collected.
- [ ] **All models benchmarked on physical Android devices** — Node latency (`< 0.04 ms` for JSON models) and `npm run build` pass; physical Android ONNX/Tesseract RAM & battery profiling pending.
- [x] **Privacy, model versioning, and rollback implemented** — `localVaultService.ts`, `ModelRegistry.ts`, `IntelligenceRepository.ts`, `ActionAuditService.ts`, and `v1` backup verified.

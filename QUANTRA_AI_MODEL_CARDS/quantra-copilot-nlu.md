# Model Card: `quantra-copilot-nlu` (v1.0.0)

- **Model ID:** `quantra-copilot-nlu`
- **Version:** `1.0.0` (Status: **Validated Hybrid NLU**)
- **Artifact:** `public/models/quantra-copilot-nlu.json` (519.0 KB)
- **Architecture:** Hybrid: Deterministic slot/regex extractors + OOD guardrail (`IntentRecognizer.ts`) + Trained Char (3–5) + Word (1–2) TF-IDF + Multinomial Logistic Regression (`LocalNluModel.ts`, `T=1.45`, `abstainThreshold=0.58`).
- **Dataset:** Quantra first-party synthetic instruction/paraphrase corpus (`scripts/datasets/copilot_nlu/build_and_train_copilot_nlu.py`, 17 classes, Quantra First-Party License).

## Measured Performance
- Disjoint-template-group split: Train `100.0%` (`n=490`), Val `68.75%` (`n=208`), Locked Test `52.20%` (`n=205`).
- Hybrid `IntentRecognizer` + `LocalNluModel` benchmark (`tests/copilot-nlu-benchmark.test.mjs`): **14/14 (100.0%)** + OOS rejection + multi-turn follow-up resolution.
- Inference latency (`tests/mobile-latency-benchmark.mjs`): **7.75 ms** cold load, **0.024 ms/query** warm.
- **Known Limitation:** TF-IDF lacks pretrained semantic embeddings for completely novel phrasing outside training vocabulary; a future quantized SLM (`Qwen2.5-0.5B-Instruct` INT4) is specified in `QUANTRA_COPILOT_MODEL_SPECIFICATION.md`.

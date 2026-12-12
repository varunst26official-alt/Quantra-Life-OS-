# Quantra AI Evaluation Report

All numbers below are directly measured from repository scripts and test suites:

| Component | Dataset / Benchmark | Accuracy | Macro-F1 | Notes |
|---|---|---|---|---|
| **Txn Classifier v2.0.0** | Merchant-grouped Val (`n=772`) | 85.23% | 84.35% | 93.64% @ `>= 0.55` (85.49% cov) |
| **Txn Classifier v2.0.0** | Merchant-grouped Locked Test (`n=804`) | 86.07% | 85.42% | 94.90% @ `>= 0.55` (87.81% cov) |
| **Txn Classifier v2.0.0** | `locked_unseen_indian_txns.csv` (`n=94`) | **90.43%** | **90.51%** | Up from v1.0.0's 85.11% / 86.45% |
| **Txn Classifier v2.0.0** | `tests/txn-classifier-benchmark.mjs` (`n=64`) | **95.31%** (61/64) | — | 1 low-conf item caught by `abstained: true` |
| **Copilot NLU v1.0.0** | Disjoint-group Locked Test (`n=205`) | 52.20% | 50.30% | TF-IDF-only without semantic embeddings |
| **Copilot Hybrid NLU** | `tests/copilot-nlu-benchmark.test.mjs` (`n=14` + 3 OOS + follow-up) | **100.0%** (14/14) | — | 3/3 OOS rejected; multi-turn PASS |
| **Food Vision v2.0.0** | `quantra-food-labels.json` Val (`n=582`) | 82.82% Top-1 / 91.07% Top-3 | — | 39/39 nutrition profiles verified |
| **Nutrition OCR** | `tests/nutrition-label-parser.test.mjs` (`n=4`) | 100.0% (4/4) | — | Real-world camera photo CER not yet measured |
| **Workout Coach** | `tests/workout-coach-validation.mjs` (`n=11`) | 100.0% (11/11) | — | Pain safety + duration validated |
| **Copilot UI Cross-Check** | `tests/copilot-ui-crosscheck.test.mjs` (`n=3`) | 100.0% (3/3) | — | Copilot <-> Zustand stores verified |

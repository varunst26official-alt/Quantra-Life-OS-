# Model Card: `quantra-txn-classifier` (v2.0.0)

- **Model ID:** `quantra-txn-classifier`
- **Version:** `2.0.0` (Status: **Validated / Production**)
- **Rollback Version:** `1.0.0` (`scripts/datasets/transactions/quantra-txn-classifier-v1-backup.json`)
- **Artifact:** `public/models/quantra-txn-classifier.json` (800.6 KB)
- **Architecture:** Character (3–5) + Word (1–2) TF-IDF (7,000-feature vocabulary) + L2-regularized Multinomial Logistic Regression (`weight_decay=1e-4`) + Validation-fitted Temperature Scaling (`T=1.200`) + Abstention Threshold (`0.55`).
- **Runtime:** 100% offline deterministic TypeScript (`src/services/localTxnClassifier.ts`), zero external APIs.

## Dataset Provenance & Split Integrity
- **Sources:** `Karthik-Eswar/indian-transaction-categorization-synthetic`, `Sumeetgpt/indian-transaction-categorization-synthetic`, `indian_upi_bank_augmented.csv` + `v2_disambiguation` (5,314 deduplicated rows after strict normalized-text deduplication).
- **Split Strategy:** Strict **merchant-grouped 70/15/15 split** (`train=3,738`, `val=772`, `locked_test=804`) with **0.0% normalized-text overlap** and **0.0% merchant-group overlap**.
- **Independent Locked Unseen Test Set:** `scripts/datasets/transactions/locked_unseen_indian_txns.csv` (`n=94` unseen regional/pan-India merchants, VPA handles, and OOD cases).

## Comparative Evaluation (v1.0.0 vs v2.0.0)

| Benchmark | v1.0.0 Acc / Macro-F1 | v2.0.0 Acc / Macro-F1 | v2.0.0 Accepted Acc (@ >=0.55) |
|---|---|---|---|
| Merchant-Grouped Val (`n=772`) | 99.61% / 99.61% *(leaked)* | 85.23% / 84.35% | 93.64% (85.49% cov) |
| Merchant-Grouped Locked Test (`n=804`) | 99.50% / 99.45% *(leaked)* | 86.07% / 85.42% | 94.90% (87.81% cov) |
| **Independent `locked_unseen_indian_txns.csv` (`n=94`)** | 85.11% / 86.45% | **90.43% / 90.51%** | **93.26%** (94.68% cov) |
| Real-World Benchmark (`tests/txn-classifier-benchmark.mjs`, `n=64`) | 98.44% *(trained on same merchants)* | **95.31%** (61/64) | — |

## Known Limitations
- Because `v2.0.0` was trained with strict merchant-grouped splitting, major pan-India brands (like `TANGEDCO`, `Flipkart`, `BookMyShow`) that were randomly assigned to `val` or `locked_test` rather than `train` are genuinely unseen during training — explaining why `lockedTest` is `86.07%` overall (`94.90%` when confident `>= 0.55`).
- Commercial license audit for the two upstream HuggingFace synthetic datasets remains `pending-commercial-license-audit`.

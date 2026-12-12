# Quantra AI Dataset Catalog

| Dataset ID | Source / URL | Samples | License | Commercial Approval | Used By |
|---|---|---|---|---|---|
| `karthik-eswar-indian-txns` | `https://huggingface.co/datasets/Karthik-Eswar/indian-transaction-categorization-synthetic` | 970 | Verify on HF card | `pending-audit` | `quantra-txn-classifier` |
| `sumeetgpt-indian-txns` | `https://huggingface.co/datasets/Sumeetgpt/indian-transaction-categorization-synthetic` | 970 | Verify on HF card | `pending-audit` | `quantra-txn-classifier` |
| `quantra-upi-bank-augmented` | `scripts/datasets/transactions/build_dataset.py` | 4,976 | Quantra First-Party | `approved` | `quantra-txn-classifier` |
| `quantra-locked-unseen-txns` | `scripts/datasets/transactions/locked_unseen_indian_txns.csv` | 94 | Quantra First-Party | `approved` (test-only) | `quantra-txn-classifier` eval |
| `quantra-copilot-nlu-corpus` | `scripts/datasets/copilot_nlu/build_and_train_copilot_nlu.py` | 903 | Quantra First-Party | `approved` | `quantra-copilot-nlu` |
| `quantra-food-v2-sources` | `rajistics/indian_food_images`, `bharat-raghunathan/indian-foods-dataset`, Wikimedia Commons, `ethz/food101` | 2,440 (1,858/582) | Mixed upstream | `pending-audit` | `quantra-food-classifier` |
| `tesseract-tessdata-fast` | `https://github.com/tesseract-ocr/tessdata_fast` | N/A (pretrained) | Apache-2.0 | `approved` | `quantra-nutrition-ocr` |

> Raw training CSVs in `scripts/datasets/` are excluded from `dist/` and mobile bundles.

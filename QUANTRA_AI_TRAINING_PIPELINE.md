# Quantra AI Training Pipeline

All training runs offline in Python 3.9 (`torch`, `numpy`, `datasets`) on local CPU/4GB-VRAM-compatible pipelines — never on the user's phone.

1. **Transaction Classifier (`scripts/datasets/transactions/train_txn_classifier_v2.py`):**
   - Deduplicates by normalized text, groups by `extract_merchant_group()`, performs 70/15/15 merchant-grouped split (`0%` overlap), tunes `weight_decay` and temperature `T` on `val` only, evaluates `v1` vs `v2` on `lockedTest` and `locked_unseen_indian_txns.csv`, and promotes `v2` only on measurable improvement (keeping `quantra-txn-classifier-v1-backup.json`).
2. **Copilot NLU (`scripts/datasets/copilot_nlu/build_and_train_copilot_nlu.py`):**
   - Generates 17-class paraphrase/typo/OOS corpus, splits by template group, trains L2-regularized Logistic Regression, fits temperature `T` on `val`, and exports `public/models/quantra-copilot-nlu.json`.
3. **Food Vision (`quantra-food-classifier.onnx`):**
   - Pre-existing INT8 ConvNeXt-Tiny preserved; future Phase 2 fine-tuning requires cleared commercial image datasets + GPU compute.

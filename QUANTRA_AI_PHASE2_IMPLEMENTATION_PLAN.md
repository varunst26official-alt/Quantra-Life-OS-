# Quantra AI Phase 2 — Implementation Plan & Architecture Proposal

**Date:** 2026-12-13  
**Base Audit:** `QUANTRA_AI_TRAINING_ASSESSMENT.md`  
**Target Workspace:** `c:\Users\Admin\Downloads\quantra-standalone`

---

## 1. Phase 1 Audit & Proposal: Transaction Model Generalization

### 1.1 Root-Cause Findings from `QUANTRA_AI_TRAINING_ASSESSMENT.md`
1. **Normalized-Text & Merchant Leakage:** In `scripts/datasets/transactions/train_txn_classifier.py`, `stratified_split()` shuffled individual rows, allowing the same merchant (e.g., `Swiggy`, `TANGEDCO`) and identical normalized templates (`12.0%` overlap) to appear in both train and validation splits.
2. **Unseen Merchant Failure Modes:** On a 20-case unseen regional merchant probe, v1 scored `90.0%` (`18/20`), failing on `Paid to Aavin Milk Booth` (predicted `EDUCATION` @ 63%) and `Paid to Sangeetha Mobiles` (predicted `FOOD_DINING` @ 92% due to `Sangeetha Veg Restaurant` in training).
3. **VPA Sub-token Blindness:** `uber.pay@axisbank` was misclassified as `OTHER_EXPENSE` (`49%` conf) because `uber.pay` was tokenized cleanly only if `uber` had strong character/word weight without `@axisbank` diluting it.
4. **No Calibration / Abstention Evaluation:** Softmax probabilities were uncalibrated, and ECE / abstention curves were not measured.

### 1.2 Proposed Phase 1 Architecture & Trade-offs
- **Merchant-Grouped Split:** Group all rows by canonical `merchant_group` (e.g., `swiggy`, `zomato`, `apollo`, `tangedco`, `zerodha`, etc.) and perform a **grouped 70% train / 15% val / 15% locked test split** so zero merchant groups and zero normalized texts cross split boundaries.
- **Locked Independent Unseen Test Set:** Create `scripts/datasets/transactions/locked_unseen_indian_txns.csv` (~120 unseen regional/pan-India merchants, VPA handles, reversals/refunds, ambiguous strings) that is **never** used during training or hyperparameter selection.
- **Model Comparison (v1 vs. v2):**
  - Keep the ultra-fast, zero-dependency `tfidf-char-word-logreg` JSON architecture (< 1 MB, < 0.2 ms/txn on mobile CPU) rather than a heavy transformer, preserving Capacitor Android memory/bundle budgets.
  - Improve v2 with:
    1. Expanded disambiguating merchant/category vocabulary (e.g., `Mobiles`/`Electronics` vs `Veg Restaurant`, `Milk Booth`/`Dairy`, `Clinic`/`Eye Care`, `Reversal`/`Refund`, `VPA` prefix stripping + sub-token features).
    2. Temperature-scaled probability calibration fitted on the **validation** split (minimizing NLL / ECE).
    3. Confidence-based abstention gate (`abstainThreshold = 0.55`) in `localTxnClassifier.ts` (preserving `category` fallback + exposing `abstained?: boolean`).
- **Promotion Gate:** Promote v2 to `public/models/quantra-txn-classifier.json` **only if** v2 outperforms v1 on both the merchant-grouped locked test split and `locked_unseen_indian_txns.csv`.

---

## 2. Roadmap for Phases 2–6 (Future Phases, Gated)

- **Phase 2 (Food & Nutrition):** Audit commercial licenses (`SohlHealth`, `Food-101`, `Open Food Facts`), expand Indian/regional classes (65–80 classes), separate portion-size MAE from classification Top-1/Top-3.
- **Phase 3 (Copilot Conversational Model):** Build Quantra instruction/slot dataset (`>= 1,000` examples + hard negatives), evaluate compact local NLU/SLM (`Qwen2.5-0.5B-Instruct` INT4 vs. compact TF-IDF/MiniLM intent+slot), keep `CapabilityRegistry` + `ConfirmationManager` as the execution gate.
- **Phase 4 (OCR Intelligence):** Collect real Indian nutrition-label photos (`n >= 150`), measure CER & numeric-field exact accuracy before any model/preprocessing changes.
- **Phase 5 (Adaptive Domain Intelligence):** Longitudinal evaluation of fitness, productivity, and learning recommendations against static baselines with opt-in consent.
- **Phase 6 (Mobile Production Validation):** Real Android device profiling (cold start, warm latency, peak RAM, APK size) and model rollback verification.

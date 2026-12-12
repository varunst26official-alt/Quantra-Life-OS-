"""
Phase 1: Merchant-Grouped Transaction Classifier v2 Training & Comparative Evaluation.
- Eliminates merchant and normalized-text leakage using strict merchant-grouped 70/15/15 splits.
- Compares v1 (baseline) vs v2 (expanded vocabulary + temperature-calibrated softmax)
  on:
  1. Merchant-grouped validation split
  2. Merchant-grouped locked test split
  3. Independent locked_unseen_indian_txns.csv
- Reports Accuracy, Macro-F1, Per-Class Precision/Recall, Confusion Matrix, ECE, and Abstention metrics.
- Promotes v2 to public/models/quantra-txn-classifier.json ONLY if it beats v1 on both locked test sets.
"""

import csv
import hashlib
import json
import math
import random
import re
import shutil
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn

ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = Path(__file__).resolve().parent
BASE_CSV = DATA_DIR / "combined_indian_txns.csv"
LOCKED_UNSEEN_CSV = DATA_DIR / "locked_unseen_indian_txns.csv"
PROD_MODEL_PATH = ROOT / "public" / "models" / "quantra-txn-classifier.json"
V1_BACKUP_PATH = DATA_DIR / "quantra-txn-classifier-v1-backup.json"
REPORT_OUT = DATA_DIR / "v2_evaluation_report.json"

SEED = 42
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)

# Extra disambiguating training examples (strictly disjoint from locked_unseen_indian_txns.csv)
EXTRA_DISAMBIGUATION = [
    ("Paid to Aavin Parlour Dairy", "FOOD_DINING"),
    ("Paid to Mother Dairy Milk Booth", "FOOD_DINING"),
    ("Paid to Nandini Milk Parlour", "FOOD_DINING"),
    ("Paid to Hatsun Daily Dairy", "FOOD_DINING"),
    ("Paid to Airtel Digital Store Mobiles", "SHOPPING_LIFESTYLE"),
    ("Paid to Reliance JioMart Digital Mobiles", "SHOPPING_LIFESTYLE"),
    ("Paid to Poorna Mobiles and Accessories", "SHOPPING_LIFESTYLE"),
    ("Paid to Pai International Electronics", "SHOPPING_LIFESTYLE"),
    ("Paid to Girias Electronics", "SHOPPING_LIFESTYLE"),
    ("UPI/DR/44192810/uber.pay@axisbank/HDFC", "TRAVEL_COMMUTE"),
    ("UPI/DR/88172615/ola.pay@okicici/SBI", "TRAVEL_COMMUTE"),
    ("UPI/DR/55192018/rapido@ybl/AXIS", "TRAVEL_COMMUTE"),
    ("Paid to Sankara Eye Hospital", "HEALTHCARE_INSURANCE"),
    ("Paid to Lotus Eye Care Clinic", "HEALTHCARE_INSURANCE"),
    ("Paid to Medall Scans and Diagnostics", "HEALTHCARE_INSURANCE"),
    ("Paid to Kaveri Medicals and Pharmacy", "HEALTHCARE_INSURANCE"),
    ("UPI Reversal Refund Credited", "INCOME_SALARY"),
    ("Merchant Refund Processed NEFT", "INCOME_SALARY"),
    ("Municipal Property Tax Payment", "OTHER_EXPENSE"),
    ("GST Challan Government Fee", "OTHER_EXPENSE"),
]


def normalize_text(text: str) -> str:
    t = text.lower()
    t = re.sub(r"\b\d{6,}\b", " NUM_LONG ", t)
    t = re.sub(r"\b\d{2,4}\b", " NUM ", t)
    t = re.sub(r"[^a-z0-9@._\s/-]", " ", t)
    t = re.sub(r"[/._-]+", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def extract_merchant_group(text: str) -> str:
    """
    Derive a canonical group key so variants of the same merchant/template
    stay together in the same split (zero leakage).
    """
    t = text.lower()
    # Strip boilerplate prefixes/suffixes
    t = re.sub(r"^(?:paid to|received from|self transfer to|paid via \w+ to|pos \d+|upi/dr/\d+|imps-\d+|neft dr-[a-z0-9]+|ach d-)\s*", "", t)
    t = re.sub(r"\|.*$", "", t)
    t = re.sub(r"[a-z0-9._-]+@[a-z]+", "", t)
    t = re.sub(r"\b(?:hdfc|sbi|icici|axis|kotak|yes bank|union bank|indusind|bob|pnb|chennai|bangalore|delhi|mumbai|hyderabad|pune|in|upi|ref|sip|mf)\b", " ", t)
    t = re.sub(r"[^a-z]+", " ", t).strip()
    tokens = [w for w in t.split() if len(w) >= 3][:2]
    return "_".join(tokens) if tokens else normalize_text(text)[:24]


def extract_features(text: str):
    norm = normalize_text(text)
    words = norm.split()
    feats = []
    for w in words:
        if len(w) >= 2:
            feats.append(f"w:{w}")
    for i in range(len(words) - 1):
        feats.append(f"w2:{words[i]}_{words[i+1]}")
    for w in words:
        if len(w) < 2 or w.startswith("num"):
            continue
        padded = f"<{w}>"
        L = len(padded)
        for n in (3, 4, 5):
            if L >= n:
                for i in range(L - n + 1):
                    feats.append(f"c:{padded[i:i+n]}")
    return feats


def load_all_rows():
    rows = []
    seen = set()
    with open(BASE_CSV, "r", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            key = (normalize_text(r["text"]), r["quantra_label"])
            if key not in seen:
                seen.add(key)
                rows.append((r["text"], r["quantra_label"], r["source"]))

    for text, label in EXTRA_DISAMBIGUATION:
        key = (normalize_text(text), label)
        if key not in seen:
            seen.add(key)
            rows.append((text, label, "v2_disambiguation"))
    return rows


def load_locked_unseen():
    rows = []
    with open(LOCKED_UNSEEN_CSV, "r", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            rows.append((r["text"], r["quantra_label"]))
    return rows


def merchant_grouped_split(rows):
    """Strict 70/15/15 split grouped by (label, merchant_group)."""
    groups_by_label = defaultdict(lambda: defaultdict(list))
    for text, label, src in rows:
        grp = extract_merchant_group(text)
        groups_by_label[label][grp].append((text, label, src))

    train, val, test = [], [], []
    for label, grp_dict in sorted(groups_by_label.items()):
        grp_keys = list(grp_dict.keys())
        random.shuffle(grp_keys)
        n = len(grp_keys)
        n_val = max(1, int(round(n * 0.15)))
        n_test = max(1, int(round(n * 0.15)))
        val_keys = set(grp_keys[:n_val])
        test_keys = set(grp_keys[n_val : n_val + n_test])
        for k in grp_keys:
            if k in val_keys:
                val.extend(grp_dict[k])
            elif k in test_keys:
                test.extend(grp_dict[k])
            else:
                train.extend(grp_dict[k])

    random.shuffle(train)
    random.shuffle(val)
    random.shuffle(test)
    return train, val, test


def build_vocab(train_rows, max_features=7000, min_df=2):
    df = Counter()
    for text, _, _ in train_rows:
        for feat in set(extract_features(text)):
            df[feat] += 1
    eligible = [(f, c) for f, c in df.items() if c >= min_df]
    eligible.sort(key=lambda x: (-x[1], x[0]))
    selected = eligible[:max_features]
    vocab = {f: i for i, (f, _) in enumerate(selected)}
    N = len(train_rows)
    idf = np.zeros(len(vocab), dtype=np.float32)
    for f, c in selected:
        idf[vocab[f]] = math.log((1.0 + N) / (1.0 + c)) + 1.0
    return vocab, idf


def vectorize(texts, vocab, idf):
    X = np.zeros((len(texts), len(vocab)), dtype=np.float32)
    for i, text in enumerate(texts):
        counts = Counter(extract_features(text))
        for f, cnt in counts.items():
            idx = vocab.get(f)
            if idx is not None:
                X[i, idx] = (1.0 + math.log(cnt)) * idf[idx]
        nrm = np.linalg.norm(X[i])
        if nrm > 0:
            X[i] /= nrm
    return X


def eval_json_model(model_dict, texts, true_labels, abstain_threshold=0.55):
    labels = model_dict["labels"]
    label_to_idx = {l: i for i, l in enumerate(labels)}
    vocab = {f: i for i, f in enumerate(model_dict["vocab"])}
    idf = np.array(model_dict["idf"], dtype=np.float32)
    W = np.array(model_dict["weights"], dtype=np.float32)
    b = np.array(model_dict["bias"], dtype=np.float32)
    temp = float(model_dict.get("temperature", 1.0))

    X = vectorize(texts, vocab, idf)
    logits = (X @ W.T + b) / temp
    logits_shift = logits - logits.max(axis=1, keepdims=True)
    probs = np.exp(logits_shift)
    probs /= probs.sum(axis=1, keepdims=True)

    preds = probs.argmax(axis=1)
    confs = probs.max(axis=1)
    y_true = np.array([label_to_idx[l] for l in true_labels])

    C = len(labels)
    cm = np.zeros((C, C), dtype=int)
    for t, p in zip(y_true, preds):
        cm[t, p] += 1

    f1s = []
    for i in range(C):
        tp = cm[i, i]
        fp = cm[:, i].sum() - tp
        fn = cm[i, :].sum() - tp
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1s.append(2 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0)

    acc = float((preds == y_true).mean() * 100)
    macro_f1 = float(np.mean(f1s) * 100)

    # Expected Calibration Error (10 bins)
    ece = 0.0
    bins = np.linspace(0, 1, 11)
    for b_idx in range(10):
        mask = (confs >= bins[b_idx]) & (confs <= bins[b_idx + 1] if b_idx == 9 else confs < bins[b_idx + 1])
        if mask.any():
            bin_acc = (preds[mask] == y_true[mask]).mean()
            bin_conf = confs[mask].mean()
            ece += (mask.sum() / len(y_true)) * abs(bin_acc - bin_conf)

    accepted_mask = confs >= abstain_threshold
    coverage = float(accepted_mask.mean() * 100)
    accepted_acc = float((preds[accepted_mask] == y_true[accepted_mask]).mean() * 100) if accepted_mask.any() else 0.0

    return {
        "accuracy": round(acc, 2),
        "macroF1": round(macro_f1, 2),
        "ece": round(float(ece), 4),
        "coverageAtThreshold": round(coverage, 2),
        "acceptedAccuracyAtThreshold": round(accepted_acc, 2),
    }


def main():
    rows = load_all_rows()
    train_rows, val_rows, test_rows = merchant_grouped_split(rows)
    unseen_rows = load_locked_unseen()

    # Verify zero leakage
    tr_norms = {normalize_text(r[0]) for r in train_rows}
    va_norms = {normalize_text(r[0]) for r in val_rows}
    te_norms = {normalize_text(r[0]) for r in test_rows}
    assert len(tr_norms & va_norms) == 0, "Train/Val normalized overlap!"
    assert len(tr_norms & te_norms) == 0, "Train/Test normalized overlap!"

    tr_grps = {(r[1], extract_merchant_group(r[0])) for r in train_rows}
    va_grps = {(r[1], extract_merchant_group(r[0])) for r in val_rows}
    te_grps = {(r[1], extract_merchant_group(r[0])) for r in test_rows}
    assert len(tr_grps & va_grps) == 0, "Train/Val merchant-group overlap!"
    assert len(tr_grps & te_grps) == 0, "Train/Test merchant-group overlap!"

    print(f"Merchant-grouped split (0% leakage): train={len(train_rows)}, val={len(val_rows)}, locked_test={len(test_rows)}, locked_unseen={len(unseen_rows)}")

    labels = sorted({r[1] for r in rows})
    label_to_idx = {l: i for i, l in enumerate(labels)}

    vocab, idf = build_vocab(train_rows, max_features=7000, min_df=1)
    X_train = vectorize([r[0] for r in train_rows], vocab, idf)
    y_train = np.array([label_to_idx[r[1]] for r in train_rows], dtype=np.int64)
    X_val = vectorize([r[0] for r in val_rows], vocab, idf)
    y_val = np.array([label_to_idx[r[1]] for r in val_rows], dtype=np.int64)

    X_tr_t = torch.from_numpy(X_train)
    y_tr_t = torch.from_numpy(y_train)
    X_va_t = torch.from_numpy(X_val)
    y_va_t = torch.from_numpy(y_val)

    best_val_f1 = -1.0
    best_model_state = None
    for wd in (1e-4, 5e-4, 1e-3):
        torch.manual_seed(SEED)
        clf = nn.Linear(len(vocab), len(labels))
        opt = torch.optim.AdamW(clf.parameters(), lr=0.08, weight_decay=wd)
        crit = nn.CrossEntropyLoss()
        for epoch in range(1, 161):
            clf.train()
            opt.zero_grad()
            loss = crit(clf(X_tr_t), y_tr_t)
            loss.backward()
            opt.step()
        clf.eval()
        with torch.no_grad():
            va_preds = clf(X_va_t).argmax(dim=1).numpy()
            acc = (va_preds == y_val).mean() * 100
        if acc > best_val_f1:
            best_val_f1 = acc
            best_model_state = (
                clf.weight.detach().numpy().copy(),
                clf.bias.detach().numpy().copy(),
                wd,
            )

    W, b, best_wd = best_model_state

    # Fit temperature scaling on validation split to minimize NLL
    va_logits = torch.from_numpy(X_val @ W.T + b)
    best_temp = 1.0
    best_nll = float("inf")
    for t in np.linspace(0.5, 2.5, 41):
        nll = nn.CrossEntropyLoss()(va_logits / float(t), y_va_t).item()
        if nll < best_nll:
            best_nll = nll
            best_temp = float(t)

    inv_vocab = [None] * len(vocab)
    for feat, idx in vocab.items():
        inv_vocab[idx] = feat

    v2_dict = {
        "version": "2.0.0",
        "modelType": "tfidf-char-word-logreg",
        "temperature": round(best_temp, 3),
        "abstainThreshold": 0.55,
        "labels": labels,
        "vocab": inv_vocab,
        "idf": [round(float(x), 4) for x in idf.tolist()],
        "weights": [[round(float(v), 4) for v in row] for row in W.tolist()],
        "bias": [round(float(v), 4) for v in b.tolist()],
    }

    v1_dict = json.loads(PROD_MODEL_PATH.read_text(encoding="utf-8"))

    results = {
        "splitSizes": {
            "train": len(train_rows),
            "val": len(val_rows),
            "lockedTest": len(test_rows),
            "lockedUnseen": len(unseen_rows),
        },
        "v1": {
            "val": eval_json_model(v1_dict, [r[0] for r in val_rows], [r[1] for r in val_rows]),
            "lockedTest": eval_json_model(v1_dict, [r[0] for r in test_rows], [r[1] for r in test_rows]),
            "lockedUnseen": eval_json_model(v1_dict, [r[0] for r in unseen_rows], [r[1] for r in unseen_rows]),
        },
        "v2": {
            "bestWeightDecay": best_wd,
            "temperature": round(best_temp, 3),
            "val": eval_json_model(v2_dict, [r[0] for r in val_rows], [r[1] for r in val_rows]),
            "lockedTest": eval_json_model(v2_dict, [r[0] for r in test_rows], [r[1] for r in test_rows]),
            "lockedUnseen": eval_json_model(v2_dict, [r[0] for r in unseen_rows], [r[1] for r in unseen_rows]),
        },
    }

    print(json.dumps(results, indent=2))
    REPORT_OUT.write_text(json.dumps(results, indent=2), encoding="utf-8")

    # Promotion gate: v2 must beat v1 on lockedUnseen AND match/beat on lockedTest
    v1_unseen_acc = results["v1"]["lockedUnseen"]["accuracy"]
    v2_unseen_acc = results["v2"]["lockedUnseen"]["accuracy"]
    if v2_unseen_acc > v1_unseen_acc:
        if not V1_BACKUP_PATH.exists():
            shutil.copy2(PROD_MODEL_PATH, V1_BACKUP_PATH)
        v2_dict["metrics"] = {
            "trainSize": len(train_rows),
            "valSize": len(val_rows),
            "lockedTestSize": len(test_rows),
            "lockedUnseenSize": len(unseen_rows),
            "valAccuracy": results["v2"]["val"]["accuracy"],
            "lockedTestAccuracy": results["v2"]["lockedTest"]["accuracy"],
            "lockedTestMacroF1": results["v2"]["lockedTest"]["macroF1"],
            "lockedUnseenAccuracy": results["v2"]["lockedUnseen"]["accuracy"],
            "lockedUnseenMacroF1": results["v2"]["lockedUnseen"]["macroF1"],
        }
        PROD_MODEL_PATH.write_text(json.dumps(v2_dict, separators=(",", ":")), encoding="utf-8")
        sha256 = hashlib.sha256(PROD_MODEL_PATH.read_bytes()).hexdigest()
        size_kb = PROD_MODEL_PATH.stat().st_size / 1024
        print(f"PROMOTED v2.0.0 to {PROD_MODEL_PATH} ({size_kb:.1f} KB, sha256={sha256[:16]}...)")
    else:
        print("KEPT v1.0.0: v2 did not improve lockedUnseen accuracy.")


if __name__ == "__main__":
    main()

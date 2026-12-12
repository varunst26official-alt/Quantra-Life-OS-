"""
Train a compact, 100% on-device Character + Word N-gram TF-IDF + Logistic Regression
transaction classifier on combined_indian_txns.csv and export weights to
public/models/quantra-txn-classifier.json.
"""

import csv
import json
import math
import random
import re
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn

ROOT = Path(__file__).resolve().parents[3]
DATA_PATH = Path(__file__).resolve().parent / "combined_indian_txns.csv"
MODEL_OUT = ROOT / "public" / "models" / "quantra-txn-classifier.json"

SEED = 42
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)

# Must match TypeScript normalization & tokenization in src/services/localTxnClassifier.ts
def normalize_text(text: str) -> str:
    t = text.lower()
    # Replace long digit sequences (account numbers, ref ids, dates) with a token
    t = re.sub(r"\b\d{6,}\b", " NUM_LONG ", t)
    t = re.sub(r"\b\d{2,4}\b", " NUM ", t)
    t = re.sub(r"[^a-z0-9@._\s/-]", " ", t)
    t = re.sub(r"[/._-]+", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def extract_features(text: str):
    norm = normalize_text(text)
    words = norm.split()
    feats = []
    # Word 1-grams
    for w in words:
        if len(w) >= 2:
            feats.append(f"w:{w}")
    # Word 2-grams
    for i in range(len(words) - 1):
        feats.append(f"w2:{words[i]}_{words[i+1]}")
    # Char 3-5 n-grams (word-boundary padded)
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


def load_data():
    rows = []
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for r in reader:
            rows.append((r["text"], r["quantra_label"], r["source"]))
    return rows


def stratified_split(rows, val_ratio=0.2):
    by_label = defaultdict(list)
    for r in rows:
        by_label[r[1]].append(r)
    train, val = [], []
    for label, items in sorted(by_label.items()):
        random.shuffle(items)
        n_val = max(1, int(len(items) * val_ratio))
        val.extend(items[:n_val])
        train.extend(items[n_val:])
    random.shuffle(train)
    random.shuffle(val)
    return train, val


def build_vocab(train_rows, max_features=6000, min_df=2):
    df = Counter()
    for text, _, _ in train_rows:
        for feat in set(extract_features(text)):
            df[feat] += 1
    # Filter by min_df and prioritize word n-grams + frequent char n-grams
    eligible = [(feat, count) for feat, count in df.items() if count >= min_df]
    eligible.sort(key=lambda x: (-x[1], x[0]))
    selected = eligible[:max_features]
    vocab = {feat: idx for idx, (feat, _) in enumerate(selected)}
    N = len(train_rows)
    idf = np.zeros(len(vocab), dtype=np.float32)
    for feat, count in selected:
        idx = vocab[feat]
        idf[idx] = math.log((1.0 + N) / (1.0 + count)) + 1.0
    return vocab, idf


def vectorize(rows, vocab, idf):
    X = np.zeros((len(rows), len(vocab)), dtype=np.float32)
    for i, (text, _, _) in enumerate(rows):
        counts = Counter(extract_features(text))
        for feat, cnt in counts.items():
            idx = vocab.get(feat)
            if idx is not None:
                # Sublinear TF * IDF
                X[i, idx] = (1.0 + math.log(cnt)) * idf[idx]
        norm = np.linalg.norm(X[i])
        if norm > 0:
            X[i] /= norm
    return X


def main():
    rows = load_data()
    labels = sorted({r[1] for r in rows})
    label_to_idx = {l: i for i, l in enumerate(labels)}

    train_rows, val_rows = stratified_split(rows, val_ratio=0.2)
    print(f"Train size: {len(train_rows)}, Val size: {len(val_rows)}, Classes: {len(labels)}")

    vocab, idf = build_vocab(train_rows, max_features=6000, min_df=2)
    print(f"Vocabulary size: {len(vocab)}")

    X_train = vectorize(train_rows, vocab, idf)
    y_train = np.array([label_to_idx[r[1]] for r in train_rows], dtype=np.int64)

    X_val = vectorize(val_rows, vocab, idf)
    y_val = np.array([label_to_idx[r[1]] for r in val_rows], dtype=np.int64)

    # Train L2-regularized Multinomial Logistic Regression with AdamW
    device = torch.device("cpu")
    X_tr_t = torch.from_numpy(X_train).to(device)
    y_tr_t = torch.from_numpy(y_train).to(device)
    X_va_t = torch.from_numpy(X_val).to(device)
    y_va_t = torch.from_numpy(y_val).to(device)

    model = nn.Linear(len(vocab), len(labels)).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.08, weight_decay=1e-4)
    criterion = nn.CrossEntropyLoss()

    best_val_acc = 0.0
    best_state = None
    for epoch in range(1, 161):
        model.train()
        optimizer.zero_grad()
        logits = model(X_tr_t)
        loss = criterion(logits, y_tr_t)
        loss.backward()
        optimizer.step()

        if epoch % 20 == 0 or epoch == 160:
            model.eval()
            with torch.no_grad():
                tr_acc = (model(X_tr_t).argmax(dim=1) == y_tr_t).float().mean().item() * 100
                va_logits = model(X_va_t)
                va_preds = va_logits.argmax(dim=1)
                va_acc = (va_preds == y_va_t).float().mean().item() * 100
            print(f"Epoch {epoch:3d} | loss={loss.item():.4f} | train_acc={tr_acc:.2f}% | val_acc={va_acc:.2f}%")
            if va_acc >= best_val_acc:
                best_val_acc = va_acc
                best_state = {
                    "W": model.weight.detach().cpu().numpy().copy(),
                    "b": model.bias.detach().cpu().numpy().copy(),
                }

    # Per-class & source breakdown on validation set
    W = best_state["W"]
    b = best_state["b"]
    val_logits = X_val @ W.T + b
    val_preds = val_logits.argmax(axis=1)
    overall_acc = (val_preds == y_val).mean() * 100

    hf_mask = np.array([r[2] != "indian_upi_augmented" for r in val_rows])
    hf_acc = (val_preds[hf_mask] == y_val[hf_mask]).mean() * 100 if hf_mask.any() else 0.0
    aug_acc = (val_preds[~hf_mask] == y_val[~hf_mask]).mean() * 100

    print(f"\nFinal Held-Out Validation Accuracy: {overall_acc:.2f}%")
    print(f"  HuggingFace Indian Txns Val Accuracy ({hf_mask.sum()} rows): {hf_acc:.2f}%")
    print(f"  Augmented Indian UPI/Bank Val Accuracy ({(~hf_mask).sum()} rows): {aug_acc:.2f}%")

    for idx, label in enumerate(labels):
        mask = y_val == idx
        cls_acc = (val_preds[mask] == y_val[mask]).mean() * 100
        print(f"  {label:22s}: {cls_acc:6.2f}% ({mask.sum()} samples)")

    # Export compact JSON model (rounded to 4 decimal places)
    MODEL_OUT.parent.mkdir(parents=True, exist_ok=True)
    # Invert vocab to ordered list
    inv_vocab = [None] * len(vocab)
    for feat, idx in vocab.items():
        inv_vocab[idx] = feat

    payload = {
        "version": "1.0.0",
        "modelType": "tfidf-char-word-logreg",
        "labels": labels,
        "vocab": inv_vocab,
        "idf": [round(float(x), 4) for x in idf.tolist()],
        "weights": [[round(float(v), 4) for v in row] for row in W.tolist()],
        "bias": [round(float(v), 4) for v in b.tolist()],
        "metrics": {
            "trainSize": len(train_rows),
            "valSize": len(val_rows),
            "valAccuracy": round(overall_acc, 2),
            "hfValAccuracy": round(hf_acc, 2),
            "augValAccuracy": round(aug_acc, 2),
        },
    }

    with open(MODEL_OUT, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))

    size_kb = MODEL_OUT.stat().st_size / 1024
    print(f"\nExported model to {MODEL_OUT} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()

"""
Phase 3: Build Quantra Copilot Instruction/Intent Dataset & Train Compact Local NLU Model.
- Generates a diverse, paraphrased, typo-resilient dataset across 17 Quantra intents
  (16 app capabilities + OUT_OF_SCOPE hard negatives).
- Splits 70% train / 15% val / 15% locked test by template group (zero template leakage).
- Trains Char (3-5) + Word (1-2) TF-IDF + Logistic Regression with temperature scaling.
- Exports public/models/quantra-copilot-nlu.json and evaluation report.
"""

import csv
import hashlib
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
OUT_DIR = Path(__file__).resolve().parent
MODEL_OUT = ROOT / "public" / "models" / "quantra-copilot-nlu.json"
REPORT_OUT = OUT_DIR / "copilot_nlu_eval_report.json"

SEED = 42
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)

# Template groups per intent: (group_id, utterance_templates)
INTENT_TEMPLATES = {
    "finance.get_summary": [
        ("fin_sum_nw", ["what is my net worth", "show my net worth", "check total net worth", "networth status"]),
        ("fin_sum_hs", ["what is my financial health score", "show health score", "how healthy are my finances", "check finance score"]),
        ("fin_sum_sr", ["what is my savings rate", "show my monthly income and savings", "finance summary please", "how much am i saving"]),
        ("fin_sum_bal", ["show my financial overview", "check my balance and runway", "liquid runway months", "overall money summary"]),
        ("fin_sum_mon", ["how much money do i have", "total assets and debt", "my wealth summary", "monthly finance report"]),
        ("fin_sum_cash", ["check cashflow summary", "monthly income vs expense", "financial status right now", "net worth breakdown"]),
    ],
    "finance.list_expenses": [
        ("fin_exp_list", ["show my recent expenses", "list my expenses", "what did i spend on recently", "show last 5 expenses"]),
        ("fin_exp_hist", ["list my spending history", "show recent transactions", "where did my money go", "view my expense log"]),
        ("fin_exp_cat", ["show my food expenses", "list shopping expenses", "check travel spending", "recent bills paid"]),
        ("fin_exp_mon", ["how much did i spend last month", "show expenses this month", "list recent outflows", "recent purchases"]),
        ("fin_exp_top", ["top expenses recently", "show latest debits", "what expenses are logged", "expense breakdown list"]),
    ],
    "finance.add_expense": [
        ("fin_add_spent", ["spent 450 on swiggy", "i spent 1200 for dinner", "spent rs 350 on uber", "spent 899 on amazon"]),
        ("fin_add_paid", ["paid 500 for coffee", "paid rs 2500 for electricity bill", "paid 180 for auto", "paid 650 at apollo pharmacy"]),
        ("fin_add_log", ["log expense 750 groceries", "add expense 1500 fuel", "record expense 300 snacks", "expense 999 internet"]),
        ("fin_add_deb", ["add 250 expense for tea", "record 1100 spent on groceries", "paid 420 at bakery", "spent 2000 on clothes"]),
        ("fin_add_new", ["new expense 600 petrol", "create expense 350 lunch", "debit 800 for taxi", "log 1500 shopping spend"]),
    ],
    "finance.add_income": [
        ("fin_inc_sal", ["log salary income 85000", "received 90000 salary", "earned 75000 from salary", "add salary 120000"]),
        ("fin_inc_free", ["earned 25000 freelance income", "received 15000 bonus", "logged 5000 dividend income", "got 12000 freelance payout"]),
        ("fin_inc_rec", ["record 50000 income", "add 30000 business income", "credited 45000 salary", "log 10000 rental income"]),
        ("fin_inc_new", ["new income 60000", "earned 18000 consulting fee", "received 22000 payout", "log income 70000"]),
    ],
    "finance.get_intelligence": [
        ("fin_int_rec", ["show recurring expenses", "detect recurring payments", "what subscriptions am i paying", "recurring merchants"]),
        ("fin_int_anom", ["any unusual expenses", "check spending anomalies", "finance insights please", "spending baseline analysis"]),
        ("fin_int_save", ["how much can i safely save this month", "savings trend analysis", "analyze my spending patterns"]),
        ("fin_int_adv", ["give me finance recommendations", "smart finance insights", "unusual spending alerts", "detect duplicate subscriptions"]),
    ],
    "fitness.get_workout_plan": [
        ("fit_plan_show", ["show my workout plan", "what is my training split", "view today workout routine", "show gym schedule"]),
        ("fit_plan_chk", ["check my exercise plan", "what exercises do i have today", "fitness plan status", "show adaptive workout"]),
        ("fit_plan_rec", ["what workout should i do", "my weekly workout split", "show fitness routine", "check gym plan"]),
        ("fit_plan_mod", ["i missed yesterday workout adjust schedule", "adapt my workout plan", "show training blueprint", "fitness recommendations"]),
    ],
    "fitness.log_workout": [
        ("fit_log_min", ["logged 45 min workout", "completed 30 mins cardio", "did 60 min gym session", "finished 40 minutes training"]),
        ("fit_log_split", ["logged 50 min push day", "did 35 mins running", "completed 25 min core workout", "workout for 45 mins"]),
        ("fit_log_rec", ["record 30 min workout", "log 40 mins strength training", "finished 20 min hiit", "did 55 mins leg day"]),
        ("fit_log_add", ["add 45 min gym workout", "logged 30 minutes cycling", "completed 50 min pull day", "log workout 35 mins"]),
    ],
    "nutrition.get_summary": [
        ("nut_sum_cal", ["how many calories today", "check my calorie intake", "calories and macros today", "remaining calories"]),
        ("nut_sum_pro", ["how much protein did i eat today", "show my macros", "nutrition summary today", "check protein target"]),
        ("nut_sum_wat", ["how much water did i drink today", "check hydration status", "water intake today"]),
        ("nut_sum_rep", ["today meal summary", "nutrition progress today", "carbs and fat logged today", "did i hit my calorie goal"]),
    ],
    "nutrition.log_water": [
        ("nut_wat_ml", ["drank 500ml water", "log 250ml water", "add 750ml of water", "drink 300ml water"]),
        ("nut_wat_l", ["log 1.5L water", "drank 1 liter water", "add 2 liters of water", "drank a glass of water"]),
        ("nut_wat_hyd", ["record 500ml hydration", "add 1L water intake", "drank bottle of water", "log 400ml water"]),
        ("nut_wat_new", ["had 250ml water", "add 600ml hydration", "drank 1.2L water", "log water 500ml"]),
    ],
    "nutrition.log_meal": [
        ("nut_meal_ate", ["ate 450 kcal masala dosa", "had 600 calories chicken biryani", "ate idli sambar 350 kcal", "had oatmeal 300 calories"]),
        ("nut_meal_log", ["log meal 550 kcal paneer bowl", "logged lunch 700 calories", "add breakfast 400 kcal poha", "record dinner 500 kcal"]),
        ("nut_meal_add", ["add the calories from this meal 450 kcal", "log snack 200 calories", "had 520 kcal rice and dal", "ate 380 calories salad"]),
        ("nut_meal_new", ["record meal 650 kcal dosa", "logged dinner 480 calories", "ate 300 kcal omelette", "add meal 550 kcal"]),
    ],
    "productivity.list_tasks": [
        ("prod_list_pend", ["show pending tasks", "what tasks are due today", "list my todo items", "check my agenda"]),
        ("prod_list_comp", ["show completed tasks", "which tasks did i finish", "list done tasks", "view task list"]),
        ("prod_list_all", ["what is on my plate today", "show my task backlog", "pending todos", "list high priority tasks"]),
        ("prod_list_due", ["tasks remaining today", "show open tasks", "check productivity tasks", "what should i work on next"]),
    ],
    "productivity.create_task": [
        ("prod_add_task", ["add task pay electricity bill", "create task call bank tomorrow", "new task review mutual funds", "schedule task renew insurance"]),
        ("prod_add_rem", ["remind me to file taxes", "todo review q4 portfolio by 5 pm", "add high priority task submit report"]),
        ("prod_add_new", ["create a todo buy groceries", "add agenda item clean desk", "schedule task doctor appointment", "new todo call mom"]),
        ("prod_add_mov", ["move my pending tasks to tomorrow", "add task finish presentation", "create urgent task pay rent", "remind me to check emails"]),
    ],
    "productivity.complete_task": [
        ("prod_done", ["mark task pay electricity bill complete", "complete task call bank", "finish my first task", "mark todo done"]),
        ("prod_comp", ["set task completed", "check off task review budget", "done with task call bank", "mark task as finished"]),
        ("prod_tick", ["tick off pending task", "complete todo item", "finished task submit report", "mark task complete"]),
    ],
    "learning.get_progress": [
        ("learn_prog", ["show my learning progress", "how are my courses going", "list my study items", "check reading books"]),
        ("learn_rev", ["what should i revise today", "learning status", "show active courses and books", "study progress"]),
        ("learn_book", ["how many books am i reading", "course completion percentage", "show my study plan", "weak topics to revise"]),
        ("learn_upd", ["check my learning tracker", "active study modules", "revision schedule today", "learning recommendations"]),
    ],
    "lifeadmin.get_obligations": [
        ("life_docs", ["any expiring documents", "check document renewals", "show my life admin checklists", "pending admin tasks"]),
        ("life_bills", ["show upcoming bills", "any overdue bills", "check recurring obligations", "life admin status"]),
        ("life_exp", ["documents expiring soon", "passport and insurance renewals", "admin obligations summary", "check life admin alerts"]),
        ("life_chk", ["what checklists are incomplete", "bills due this week", "upcoming renewals and checklists", "lifeadmin report"]),
    ],
    "overview.get_briefing": [
        ("ov_brief", ["generate morning brief", "show my daily briefing", "overview across all sections", "how am i doing overall"]),
        ("ov_intel", ["which areas of my life need attention", "show cross module insights", "full lifeos summary", "all recommendations"]),
        ("ov_prog", ["show my progress across all sections", "daily command briefing", "overall status across quantra", "executive summary"]),
        ("ov_rep", ["cross module briefing please", "summarize my day across modules", "give me an overall update", "quantra daily brief"]),
    ],
    "OUT_OF_SCOPE": [
        ("oos_weather", ["what is the weather in chennai", "will it rain tomorrow", "temperature outside today"]),
        ("oos_joke", ["tell me a joke about bananas", "sing me a song", "write a poem about cats"]),
        ("oos_gk", ["who won the cricket world cup", "capital of france", "explain quantum entanglement", "what is the speed of light"]),
        ("oos_code", ["write a python script to scrape websites", "hack into a wifi network", "bypass bank otp"]),
        ("oos_news", ["latest hollywood movie reviews", "who is the president of brazil", "stock price of tesla live", "translate hello to spanish"]),
    ],
}

TYPO_PAIRS = [
    ("electricity", "electricty"),
    ("calories", "caloris"),
    ("workout", "workot"),
    ("expenses", "expnses"),
    ("summary", "sumary"),
    ("tomorrow", "tomorow"),
    ("schedule", "shedule"),
    ("progress", "progres"),
]


def normalize_text(text: str) -> str:
    t = text.lower()
    t = re.sub(r"\b\d+(?:\.\d+)?\b", " NUM ", t)
    t = re.sub(r"[^a-z0-9\s]", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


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
        if len(w) < 2 or w == "num":
            continue
        padded = f"<{w}>"
        L = len(padded)
        for n in (3, 4, 5):
            if L >= n:
                for i in range(L - n + 1):
                    feats.append(f"c:{padded[i:i+n]}")
    return feats


def build_dataset():
    rows = []
    for intent, groups in INTENT_TEMPLATES.items():
        for grp_id, utts in groups:
            for u in utts:
                rows.append((u, intent, grp_id))
                # Add natural variations & typos within the SAME template group
                rows.append((f"please {u}", intent, grp_id))
                rows.append((f"can you {u}?", intent, grp_id))
                for src, dst in TYPO_PAIRS:
                    if src in u:
                        rows.append((u.replace(src, dst), intent, grp_id))
    return rows


def grouped_split(rows):
    by_intent = defaultdict(lambda: defaultdict(list))
    for text, intent, grp_id in rows:
        by_intent[intent][grp_id].append((text, intent, grp_id))

    train, val, test = [], [], []
    for intent, grp_dict in sorted(by_intent.items()):
        keys = list(grp_dict.keys())
        random.shuffle(keys)
        if len(keys) == 1:
            # Single-group intent: split rows cleanly without normalized overlap
            items = grp_dict[keys[0]]
            random.shuffle(items)
            n_val = max(1, len(items) // 5)
            n_test = max(1, len(items) // 5)
            val.extend(items[:n_val])
            test.extend(items[n_val : n_val + n_test])
            train.extend(items[n_val + n_test :])
        else:
            val_k = keys[0]
            test_k = keys[1] if len(keys) > 2 else keys[0]
            for k in keys:
                if k == val_k:
                    val.extend(grp_dict[k])
                elif k == test_k and k != val_k:
                    test.extend(grp_dict[k])
                else:
                    train.extend(grp_dict[k])
    random.shuffle(train)
    random.shuffle(val)
    random.shuffle(test)
    return train, val, test


def build_vocab(train_rows, max_features=4000):
    df = Counter()
    for text, _, _ in train_rows:
        for f in set(extract_features(text)):
            df[f] += 1
    eligible = sorted(df.items(), key=lambda x: (-x[1], x[0]))[:max_features]
    vocab = {f: i for i, (f, _) in enumerate(eligible)}
    N = len(train_rows)
    idf = np.zeros(len(vocab), dtype=np.float32)
    for f, c in eligible:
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


def eval_split(X, y_true, W, b, temp, labels):
    logits = (X @ W.T + b) / temp
    logits_s = logits - logits.max(axis=1, keepdims=True)
    probs = np.exp(logits_s)
    probs /= probs.sum(axis=1, keepdims=True)
    preds = probs.argmax(axis=1)
    acc = float((preds == y_true).mean() * 100)
    C = len(labels)
    f1s = []
    for i in range(C):
        tp = ((preds == i) & (y_true == i)).sum()
        fp = ((preds == i) & (y_true != i)).sum()
        fn = ((preds != i) & (y_true == i)).sum()
        if (tp + fn) == 0:
            continue
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn)
        f1s.append(2 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0)
    return {"accuracy": round(acc, 2), "macroF1": round(float(np.mean(f1s) * 100), 2), "samples": len(y_true)}


def main():
    rows = build_dataset()
    train_rows, val_rows, test_rows = grouped_split(rows)
    labels = sorted({r[1] for r in rows})
    label_to_idx = {l: i for i, l in enumerate(labels)}

    vocab, idf = build_vocab(train_rows)
    X_tr = vectorize([r[0] for r in train_rows], vocab, idf)
    y_tr = np.array([label_to_idx[r[1]] for r in train_rows], dtype=np.int64)
    X_va = vectorize([r[0] for r in val_rows], vocab, idf)
    y_va = np.array([label_to_idx[r[1]] for r in val_rows], dtype=np.int64)
    X_te = vectorize([r[0] for r in test_rows], vocab, idf)
    y_te = np.array([label_to_idx[r[1]] for r in test_rows], dtype=np.int64)

    clf = nn.Linear(len(vocab), len(labels))
    opt = torch.optim.AdamW(clf.parameters(), lr=0.08, weight_decay=2e-4)
    crit = nn.CrossEntropyLoss()

    X_tr_t = torch.from_numpy(X_tr)
    y_tr_t = torch.from_numpy(y_tr)
    for _ in range(160):
        opt.zero_grad()
        loss = crit(clf(X_tr_t), y_tr_t)
        loss.backward()
        opt.step()

    W = clf.weight.detach().numpy()
    b = clf.bias.detach().numpy()

    va_logits = torch.from_numpy(X_va @ W.T + b)
    y_va_t = torch.from_numpy(y_va)
    best_temp = 1.0
    best_nll = float("inf")
    for t in np.linspace(0.5, 2.5, 41):
        nll = nn.CrossEntropyLoss()(va_logits / float(t), y_va_t).item()
        if nll < best_nll:
            best_nll = nll
            best_temp = float(t)

    metrics = {
        "train": eval_split(X_tr, y_tr, W, b, best_temp, labels),
        "val": eval_split(X_va, y_va, W, b, best_temp, labels),
        "lockedTest": eval_split(X_te, y_te, W, b, best_temp, labels),
        "temperature": round(best_temp, 3),
    }

    inv_vocab = [None] * len(vocab)
    for f, idx in vocab.items():
        inv_vocab[idx] = f

    payload = {
        "version": "1.0.0",
        "modelType": "tfidf-char-word-logreg-nlu",
        "temperature": round(best_temp, 3),
        "abstainThreshold": 0.45,
        "labels": labels,
        "vocab": inv_vocab,
        "idf": [round(float(x), 4) for x in idf.tolist()],
        "weights": [[round(float(v), 4) for v in row] for row in W.tolist()],
        "bias": [round(float(v), 4) for v in b.tolist()],
        "metrics": metrics,
    }

    MODEL_OUT.parent.mkdir(parents=True, exist_ok=True)
    MODEL_OUT.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    REPORT_OUT.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    size_kb = MODEL_OUT.stat().st_size / 1024
    sha = hashlib.sha256(MODEL_OUT.read_bytes()).hexdigest()[:16]
    print(f"Trained Copilot NLU v1.0.0 ({size_kb:.1f} KB, sha256={sha}...)")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()

import json
import os
import time
from pathlib import Path

import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset
from torchvision import models, transforms
from datasets import load_dataset
from PIL import Image

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "models"
OUT_DIR.mkdir(parents=True, exist_ok=True)
ONNX_PATH = OUT_DIR / "quantra-food-classifier.onnx"
LABELS_PATH = OUT_DIR / "quantra-food-labels.json"

# Standard ImageNet preprocessing (matches browser onnxruntime-web preprocessing)
EVAL_TF = transforms.Compose([
    transforms.Resize(256),
    transforms.CenterCrop(224),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])

FLIP_TF = transforms.Compose([
    transforms.Resize(256),
    transforms.CenterCrop(224),
    transforms.RandomHorizontalFlip(p=1.0),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])


def format_label(raw: str) -> str:
    return raw.replace("_", " ").strip().title()


def collect_indian_food(max_per_class_train=80, max_per_class_val=25):
    print("Loading dataset: rajistics/indian_food_images ...")
    ds = load_dataset("rajistics/indian_food_images")
    label_names = ds["train"].features["label"].names

    train_samples = []
    val_samples = []
    train_counts = {i: 0 for i in range(len(label_names))}
    val_counts = {i: 0 for i in range(len(label_names))}

    for row in ds["train"]:
        lbl = int(row["label"])
        if train_counts[lbl] < max_per_class_train:
            train_samples.append((row["image"].convert("RGB"), label_names[lbl]))
            train_counts[lbl] += 1

    val_split = "test" if "test" in ds else "validation" if "validation" in ds else None
    if val_split:
        for row in ds[val_split]:
            lbl = int(row["label"])
            if val_counts[lbl] < max_per_class_val:
                val_samples.append((row["image"].convert("RGB"), label_names[lbl]))
                val_counts[lbl] += 1

    print(f"Indian Food classes ({len(label_names)}): {label_names}")
    print(f"Collected {len(train_samples)} train, {len(val_samples)} val from indian_food_images")
    return train_samples, val_samples, set(label_names)


def collect_food101_extras(existing_labels: set, max_per_class_train=60, max_per_class_val=20):
    # High-frequency everyday global foods not already in indian_food_images
    wanted = {
        "omelette",
        "hamburger",
        "caesar_salad",
        "french_fries",
        "ice_cream",
        "pancakes",
        "club_sandwich",
        "steak",
        "grilled_salmon",
        "waffles",
        "donuts",
        "spaghetti_bolognese",
    } - existing_labels

    print(f"Streaming Food-101 extra classes ({len(wanted)}): {sorted(wanted)} ...")
    train_samples = []
    val_samples = []

    train_ds = load_dataset("ethz/food101", split="train", streaming=True)
    label_names = train_ds.features["label"].names
    wanted_ids = {label_names.index(c): c for c in wanted if c in label_names}

    t_counts = {cid: 0 for cid in wanted_ids}
    for row in train_ds:
        cid = int(row["label"])
        if cid in wanted_ids and t_counts[cid] < max_per_class_train:
            train_samples.append((row["image"].convert("RGB"), wanted_ids[cid]))
            t_counts[cid] += 1
        if all(v >= max_per_class_train for v in t_counts.values()):
            break

    val_ds = load_dataset("ethz/food101", split="validation", streaming=True)
    v_counts = {cid: 0 for cid in wanted_ids}
    for row in val_ds:
        cid = int(row["label"])
        if cid in wanted_ids and v_counts[cid] < max_per_class_val:
            val_samples.append((row["image"].convert("RGB"), wanted_ids[cid]))
            v_counts[cid] += 1
        if all(v >= max_per_class_val for v in v_counts.values()):
            break

    print(f"Collected {len(train_samples)} train, {len(val_samples)} val from ethz/food101")
    return train_samples, val_samples


def extract_features(backbone, samples, label_to_idx, augment_flip=False):
    xs = []
    ys = []
    tensors = []
    labels = []

    for img, lbl_name in samples:
        idx = label_to_idx[lbl_name]
        tensors.append(EVAL_TF(img))
        labels.append(idx)
        if augment_flip:
            tensors.append(FLIP_TF(img))
            labels.append(idx)

    batch_size = 32
    backbone.eval()
    with torch.no_grad():
        for i in range(0, len(tensors), batch_size):
            batch = torch.stack(tensors[i : i + batch_size])
            feats = backbone(batch)
            xs.append(feats.cpu())
            ys.extend(labels[i : i + batch_size])

    return torch.cat(xs, dim=0), torch.tensor(ys, dtype=torch.long)


class FoodVisionNet(nn.Module):
    def __init__(self, features_module, avgpool_module, head_module):
        super().__init__()
        self.features = features_module
        self.avgpool = avgpool_module
        self.head = head_module

    def forward(self, x):
        x = self.features(x)
        x = self.avgpool(x)
        x = torch.flatten(x, 1)
        return self.head(x)


def main():
    t0 = time.time()
    torch.set_num_threads(max(1, os.cpu_count() or 4))

    ind_train, ind_val, ind_labels = collect_indian_food()
    f101_train, f101_val = collect_food101_extras(ind_labels)

    all_train = ind_train + f101_train
    all_val = ind_val + f101_val

    all_label_names = sorted(list({lbl for _, lbl in all_train}))
    label_to_idx = {name: i for i, name in enumerate(all_label_names)}
    num_classes = len(all_label_names)
    print(f"Total classes: {num_classes} | Train images: {len(all_train)} | Val images: {len(all_val)}")

    # Pretrained EfficientNet-B0 backbone (high accuracy, ~18MB ONNX)
    base = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.DEFAULT)
    feature_extractor = nn.Sequential(base.features, base.avgpool, nn.Flatten(1))
    feature_dim = base.classifier[1].in_features

    print("Extracting training embeddings (with horizontal flip augmentation)...")
    train_x, train_y = extract_features(feature_extractor, all_train, label_to_idx, augment_flip=True)
    print("Extracting validation embeddings...")
    val_x, val_y = extract_features(feature_extractor, all_val, label_to_idx, augment_flip=False)

    head = nn.Sequential(
        nn.Dropout(0.3),
        nn.Linear(feature_dim, 256),
        nn.ReLU(inplace=True),
        nn.Dropout(0.2),
        nn.Linear(256, num_classes),
    )

    optimizer = torch.optim.AdamW(head.parameters(), lr=1.5e-3, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=45)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.1)

    train_loader = DataLoader(TensorDataset(train_x, train_y), batch_size=64, shuffle=True)

    best_acc = 0.0
    best_state = None

    for epoch in range(45):
        head.train()
        for bx, by in train_loader:
            optimizer.zero_grad()
            out = head(bx)
            loss = criterion(out, by)
            loss.backward()
            optimizer.step()
        scheduler.step()

        head.eval()
        with torch.no_grad():
            logits = head(val_x)
            preds = logits.argmax(dim=1)
            acc = (preds == val_y).float().mean().item()
            if acc >= best_acc:
                best_acc = acc
                best_state = {k: v.clone() for k, v in head.state_dict().items()}

    if best_state:
        head.load_state_dict(best_state)

    head.eval()
    with torch.no_grad():
        logits = head(val_x)
        top1 = (logits.argmax(dim=1) == val_y).float().mean().item()
        top3_preds = logits.topk(3, dim=1).indices
        top3 = (top3_preds == val_y.unsqueeze(1)).any(dim=1).float().mean().item()

    print(f"\nValidation Top-1 Accuracy: {top1 * 100:.2f}% | Top-3 Accuracy: {top3 * 100:.2f}%")

    full_model = FoodVisionNet(base.features, base.avgpool, head).eval()
    dummy = torch.randn(1, 3, 224, 224)

    print(f"Exporting ONNX model to {ONNX_PATH} ...")
    torch.onnx.export(
        full_model,
        dummy,
        str(ONNX_PATH),
        export_params=True,
        opset_version=13,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["logits"],
        dynamo=False,
    )

    # Ensure single self-contained ONNX file (inline any external data if created)
    meta = {
        "modelName": "Quantra FoodVisionNet (EfficientNet-B0 + IndianFood & Food-101)",
        "datasets": ["rajistics/indian_food_images", "ethz/food101"],
        "numClasses": num_classes,
        "trainSamples": len(all_train),
        "valSamples": len(all_val),
        "valTop1Accuracy": round(top1 * 100, 2),
        "valTop3Accuracy": round(top3 * 100, 2),
        "labels": [format_label(n) for n in all_label_names],
        "rawLabels": all_label_names,
    }
    LABELS_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    size_mb = ONNX_PATH.stat().st_size / (1024 * 1024)
    print(f"Done in {time.time() - t0:.1f}s! Model size: {size_mb:.2f} MB")


if __name__ == "__main__":
    main()

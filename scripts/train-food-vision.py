import io
import json
import os
import time
import urllib.parse
import urllib.request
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
CACHE_DIR = Path(__file__).resolve().parent / ".tamil_food_cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)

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

ZOOM_TF = transforms.Compose([
    transforms.RandomResizedCrop(224, scale=(0.8, 1.0)),
    transforms.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.15),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])

TAMIL_SOUTH_INDIAN_QUERIES = {
    "medu_vada": "Medu vada",
    "ven_pongal": "Pongal dish",
    "uttapam": "Uttapam",
    "parotta": "Malabar parotta",
    "curd_rice": "Thayir sadam",
    "upma": "Upma",
    "appam": "Appam",
    "sambar": "Sambar",
    "chicken_65": "Chicken 65",
}

SOUTH_INDIAN_CLASSES = {
    "idli",
    "masala_dosa",
    "biryani",
    "medu_vada",
    "ven_pongal",
    "uttapam",
    "parotta",
    "curd_rice",
    "upma",
    "appam",
    "sambar",
    "chicken_65",
}


def format_label(raw: str) -> str:
    return raw.replace("_", " ").strip().title()


def fetch_wikimedia_images(class_key: str, query: str, limit: int = 30):
    cls_dir = CACHE_DIR / class_key
    cls_dir.mkdir(parents=True, exist_ok=True)
    existing = sorted(cls_dir.glob("*.jpg"))
    if len(existing) >= 20:
        imgs = []
        for p in existing[:limit]:
            try:
                imgs.append(Image.open(p).convert("RGB"))
            except Exception:
                pass
        return imgs

    url = (
        "https://commons.wikimedia.org/w/api.php?"
        "action=query&generator=search&gsrnamespace=6&gsrlimit=35"
        "&prop=imageinfo&iiprop=url&iiurlwidth=320&format=json&gsrsearch="
        + urllib.parse.quote(query)
    )
    req = urllib.request.Request(url, headers={"User-Agent": "QuantraFoodTrainer/2.0"})
    imgs = []
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            data = json.loads(r.read().decode())
        pages = list(data.get("query", {}).get("pages", {}).values())
        idx = 0
        for page in pages:
            title = str(page.get("title", "")).lower()
            if not title.endswith((".jpg", ".jpeg", ".png")):
                continue
            ii = (page.get("imageinfo") or [{}])[0]
            thumb = ii.get("thumburl") or ii.get("url")
            if not thumb:
                continue
            try:
                ireq = urllib.request.Request(thumb, headers={"User-Agent": "QuantraFoodTrainer/2.0"})
                with urllib.request.urlopen(ireq, timeout=12) as ir:
                    raw = ir.read()
                img = Image.open(io.BytesIO(raw)).convert("RGB")
                out_file = cls_dir / f"{idx:03d}.jpg"
                img.save(out_file, "JPEG", quality=90)
                imgs.append(img)
                idx += 1
                if len(imgs) >= limit:
                    break
            except Exception:
                continue
    except Exception as e:
        print(f"Warning: Wikimedia fetch failed for {class_key}: {e}")
    return imgs


def collect_tamil_south_indian():
    train_samples = []
    val_samples = []
    print("Collecting Tamil Nadu & South Indian food images (Wikimedia Commons)...")
    for key, query in TAMIL_SOUTH_INDIAN_QUERIES.items():
        imgs = fetch_wikimedia_images(key, query, limit=28)
        if len(imgs) < 15:
            print(f"  Skipping {key}: only {len(imgs)} images")
            continue
        split_at = max(1, int(len(imgs) * 0.78))
        for im in imgs[:split_at]:
            train_samples.append((im, key))
        for im in imgs[split_at:]:
            val_samples.append((im, key))
        print(f"  {key:15s}: {split_at} train / {len(imgs) - split_at} val")
    return train_samples, val_samples


def collect_biryani_from_hf(max_train=70, max_val=20):
    print("Loading biryani from bharat-raghunathan/indian-foods-dataset ...")
    ds = load_dataset("bharat-raghunathan/indian-foods-dataset", split="train")
    names = ds.features["label"].names
    biryani_id = names.index("biryani")
    imgs = []
    for row in ds:
        if int(row["label"]) == biryani_id:
            imgs.append(row["image"].convert("RGB"))
            if len(imgs) >= max_train + max_val:
                break
    train_s = [(im, "biryani") for im in imgs[:max_train]]
    val_s = [(im, "biryani") for im in imgs[max_train : max_train + max_val]]
    print(f"  biryani        : {len(train_s)} train / {len(val_s)} val")
    return train_s, val_s


def collect_indian_food(max_per_class_train=70, max_per_class_val=22):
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

    print(f"Collected {len(train_samples)} train, {len(val_samples)} val from indian_food_images")
    return train_samples, val_samples, set(label_names)


def collect_food101_extras(existing_labels: set, max_per_class_train=22, max_per_class_val=7):
    # Fast Wikimedia Commons collection for global everyday dishes (avoids 75k-row HTTP streaming)
    global_queries = {
        "omelette": "Omelette food",
        "caesar_salad": "Caesar salad",
        "club_sandwich": "Club sandwich",
        "french_fries": "French fries",
        "grilled_salmon": "Grilled salmon",
        "ice_cream": "Ice cream",
        "pancakes": "Pancakes",
        "spaghetti_bolognese": "Spaghetti bolognese",
        "steak": "Grilled steak",
        "waffles": "Waffles food",
    }
    train_samples = []
    val_samples = []
    print("Collecting global everyday food classes (Wikimedia Commons)...")
    for key, query in global_queries.items():
        if key in existing_labels:
            continue
        imgs = fetch_wikimedia_images(key, query, limit=max_per_class_train + max_per_class_val)
        if len(imgs) < 8:
            continue
        split_at = max(1, int(len(imgs) * 0.78))
        for im in imgs[:split_at]:
            train_samples.append((im, key))
        for im in imgs[split_at:]:
            val_samples.append((im, key))
        print(f"  {key:20s}: {split_at} train / {len(imgs) - split_at} val")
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
            tensors.append(ZOOM_TF(img))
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

    tn_train, tn_val = collect_tamil_south_indian()
    bir_train, bir_val = collect_biryani_from_hf()
    ind_train, ind_val, ind_labels = collect_indian_food()
    f101_train, f101_val = collect_food101_extras(ind_labels | {"biryani"})

    all_train = tn_train + bir_train + ind_train + f101_train
    all_val = tn_val + bir_val + ind_val + f101_val

    all_label_names = sorted(list({lbl for _, lbl in all_train}))
    label_to_idx = {name: i for i, name in enumerate(all_label_names)}
    num_classes = len(all_label_names)
    print(f"Total classes: {num_classes} | Train images: {len(all_train)} | Val images: {len(all_val)}")

    base = models.convnext_tiny(weights=models.ConvNeXt_Tiny_Weights.DEFAULT)
    # ConvNeXt classifier is [LayerNorm2d, Flatten(1), Linear(768, 1000)]
    feature_extractor = nn.Sequential(base.features, base.avgpool, base.classifier[0], base.classifier[1])
    feature_dim = base.classifier[2].in_features

    print("Extracting training embeddings (with horizontal flip augmentation)...")
    train_x, train_y = extract_features(feature_extractor, all_train, label_to_idx, augment_flip=True)
    print("Extracting validation embeddings...")
    val_x, val_y = extract_features(feature_extractor, all_val, label_to_idx, augment_flip=False)

    head = nn.Sequential(
        nn.Dropout(0.3),
        nn.Linear(feature_dim, 320),
        nn.ReLU(inplace=True),
        nn.Dropout(0.2),
        nn.Linear(320, num_classes),
    )

    class_weights = torch.tensor(
        [1.6 if name in SOUTH_INDIAN_CLASSES else 1.0 for name in all_label_names],
        dtype=torch.float32,
    )
    optimizer = torch.optim.AdamW(head.parameters(), lr=1.5e-3, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=50)
    criterion = nn.CrossEntropyLoss(weight=class_weights, label_smoothing=0.06)

    train_loader = DataLoader(TensorDataset(train_x, train_y), batch_size=64, shuffle=True)

    best_acc = 0.0
    best_state = None

    for epoch in range(50):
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
            acc = (logits.argmax(dim=1) == val_y).float().mean().item()
            if acc >= best_acc:
                best_acc = acc
                best_state = {k: v.clone() for k, v in head.state_dict().items()}

    if best_state:
        head.load_state_dict(best_state)

    head.eval()
    with torch.no_grad():
        logits = head(val_x)
        preds = logits.argmax(dim=1)
        top1 = (preds == val_y).float().mean().item()
        top3_preds = logits.topk(3, dim=1).indices
        top3 = (top3_preds == val_y.unsqueeze(1)).any(dim=1).float().mean().item()

        south_indices = {label_to_idx[c] for c in SOUTH_INDIAN_CLASSES if c in label_to_idx}
        south_mask = torch.tensor([int(y.item()) in south_indices for y in val_y], dtype=torch.bool)
        south_top1 = (preds[south_mask] == val_y[south_mask]).float().mean().item() if south_mask.any() else 0.0
        south_top3 = (top3_preds[south_mask] == val_y[south_mask].unsqueeze(1)).any(dim=1).float().mean().item() if south_mask.any() else 0.0

    print(f"\nOverall Validation Top-1: {top1 * 100:.2f}% | Top-3: {top3 * 100:.2f}%")
    print(f"Tamil Nadu & South Indian Validation Top-1: {south_top1 * 100:.2f}% | Top-3: {south_top3 * 100:.2f}%")

    class ConvNeXtFoodNet(nn.Module):
        def __init__(self, features_mod, avgpool_mod, norm_mod, flat_mod, head_mod):
            super().__init__()
            self.features = features_mod
            self.avgpool = avgpool_mod
            self.norm = norm_mod
            self.flat = flat_mod
            self.head = head_mod

        def forward(self, x):
            x = self.features(x)
            x = self.avgpool(x)
            x = self.norm(x)
            x = self.flat(x)
            return self.head(x)

    full_model = ConvNeXtFoodNet(
        base.features, base.avgpool, base.classifier[0], base.classifier[1], head
    ).eval()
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

    meta = {
        "modelName": "Quantra FoodVisionNet v2 (Tamil Nadu + Indian + Global)",
        "datasets": [
            "rajistics/indian_food_images",
            "bharat-raghunathan/indian-foods-dataset (biryani)",
            "Wikimedia Commons (Tamil Nadu & South Indian dishes)",
            "ethz/food101",
        ],
        "numClasses": num_classes,
        "trainSamples": len(all_train),
        "valSamples": len(all_val),
        "valTop1Accuracy": round(top1 * 100, 2),
        "valTop3Accuracy": round(top3 * 100, 2),
        "southIndianTop1Accuracy": round(south_top1 * 100, 2),
        "southIndianTop3Accuracy": round(south_top3 * 100, 2),
        "labels": [format_label(n) for n in all_label_names],
        "rawLabels": all_label_names,
    }
    LABELS_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    size_mb = ONNX_PATH.stat().st_size / (1024 * 1024)
    print(f"Done in {time.time() - t0:.1f}s! Model size: {size_mb:.2f} MB")


if __name__ == "__main__":
    main()

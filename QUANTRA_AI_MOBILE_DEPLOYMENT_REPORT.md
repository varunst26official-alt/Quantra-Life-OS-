# Quantra AI Mobile Deployment Report

## 1. On-Device Asset Footprint
- `public/models/quantra-food-classifier.onnx`: **28.5 MB** (lazy-loaded via `onnxruntime-web` WASM in `public/ort/`)
- `public/tesseract/eng.traineddata.gz` + workers: **~16.6 MB** (lazy-loaded on OCR scan)
- `public/models/quantra-txn-classifier.json`: **800.6 KB** (zero-dependency JSON)
- `public/models/quantra-copilot-nlu.json`: **519.0 KB** (zero-dependency JSON)

## 2. Measured Desktop/Node Inference Latency (`tests/mobile-latency-benchmark.mjs`)
- **Transaction Classifier (`v2.0.0`):** Cold load = **8.06 ms**, Warm avg = **0.039 ms / txn**
- **Copilot NLU (`v1.0.0`):** Cold load = **7.75 ms**, Warm avg = **0.024 ms / query**

## 3. Rollback & Offline Resilience
- **Offline:** All 4 local AI models run 100% offline with deterministic keyword fallbacks if JSON assets are not yet loaded.
- **Rollback:** `ModelRegistry.ts` tracks versions; `scripts/datasets/transactions/quantra-txn-classifier-v1-backup.json` provides instant v1.0.0 rollback.
- **Pending Mobile Verification:** Physical low/mid/high-tier Android device profiling (cold ONNX load, peak RAM, battery) has not yet been executed in this terminal environment.

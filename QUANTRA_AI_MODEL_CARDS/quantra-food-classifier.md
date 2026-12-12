# Model Card: `quantra-food-classifier` (v2.0.0)

- **Model ID:** `quantra-food-classifier`
- **Version:** `2.0.0` (Status: **Production / Preserved Baseline**)
- **Artifact:** `public/models/quantra-food-classifier.onnx` (28.5 MB, INT8 quantized ConvNeXt-Tiny)
- **Labels File:** `public/models/quantra-food-labels.json` (39 classes)
- **Runtime:** `onnxruntime-web` (`src/services/foodVisionService.ts`) + Portion/Uncertainty layer (`src/intelligence/engines/nutrition/PortionAndNutritionEstimator.ts`)

## Dataset Provenance
- `rajistics/indian_food_images`
- `bharat-raghunathan/indian-foods-dataset` (biryani)
- Wikimedia Commons (Tamil Nadu & South Indian dishes)
- `ethz/food101`
- **License Status:** `pending-commercial-license-audit`

## Measured Performance (per `quantra-food-labels.json`)
- Train samples: `1,858` | Validation samples: `582`
- Overall Top-1 Accuracy: **82.82%** | Overall Top-3 Accuracy: **91.07%**
- South Indian Top-1 Accuracy: **80.0%** | South Indian Top-3 Accuracy: **90.83%**
- Nutrition Profile Coverage: **39/39 (100%)** verified in `tests/food-and-portion-eval.test.mjs`

## Known Limitations & Portion Separation
- Single-photo classification does not measure mass (grams). `PortionAndNutritionEstimator.ts` explicitly marks all photo nutrition outputs `isEstimated: true` with `+/-25%` portion range (or `+/-10%` when user specifies grams).
- Missing common Indian dishes (Poha, Khichdi, Paratha, Rasam, Kootu, Thali) — planned for Phase 2 fine-tuning once commercial image licenses are cleared.

# Model Card: `quantra-nutrition-ocr` (v7.0.0)

- **Model ID:** `quantra-nutrition-ocr`
- **Version:** `7.0.0` (Status: **Validated Baseline**)
- **Artifact:** `public/tesseract/eng.traineddata.gz` (2.9 MB) + Tesseract WASM (`public/tesseract/`)
- **Parser:** Deterministic `src/services/nutritionLabelParser.ts`
- **License:** Apache-2.0 (`tesseract-ocr/tessdata_fast`)

## Measured Performance
- Deterministic parser unit suite (`tests/nutrition-label-parser.test.mjs`): **4/4 (100%)** passing (handles per-100g, per-serving, missing energy estimation, and noisy OCR artifacts like `9->g`).
- **Known Limitation:** Real-world camera photo CER, WER, and numeric-field accuracy on curved/glare Indian packaging (`n >= 150`) have not yet been benchmarked.

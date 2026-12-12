export interface LocalModelManifest {
  modelId: string;
  version: string;
  task: 'food_vision' | 'nutrition_ocr' | 'transaction_classification' | 'copilot_nlu';
  assetPath: string;
  runtime: 'onnxruntime-web' | 'tesseract.js' | 'tfidf-logreg-json' | 'deterministic-hybrid';
  sizeBytes?: number;
  licenseStatus: 'verified' | 'pending-audit';
  trainingSources: string[];
  metrics: Record<string, number | string>;
  rollbackSupported: boolean;
}

export const QUANTRA_MODEL_REGISTRY: LocalModelManifest[] = [
  {
    modelId: 'quantra-food-classifier',
    version: '2.0.0',
    task: 'food_vision',
    assetPath: '/models/quantra-food-classifier.onnx',
    runtime: 'onnxruntime-web',
    sizeBytes: 28548655,
    licenseStatus: 'pending-audit',
    trainingSources: [
      'rajistics/indian_food_images',
      'bharat-raghunathan/indian-foods-dataset',
      'Wikimedia Commons (Tamil Nadu & South Indian dishes)',
      'ethz/food101',
    ],
    metrics: {
      numClasses: 39,
      valTop1Accuracy: 82.82,
      valTop3Accuracy: 91.07,
      southIndianTop1Accuracy: 80.0,
      southIndianTop3Accuracy: 90.83,
    },
    rollbackSupported: true,
  },
  {
    modelId: 'quantra-txn-classifier',
    version: '2.0.0',
    task: 'transaction_classification',
    assetPath: '/models/quantra-txn-classifier.json',
    runtime: 'tfidf-logreg-json',
    sizeBytes: 819814,
    licenseStatus: 'pending-audit',
    trainingSources: [
      'Karthik-Eswar/indian-transaction-categorization-synthetic',
      'Sumeetgpt/indian-transaction-categorization-synthetic',
      'scripts/datasets/transactions/indian_upi_bank_augmented.csv',
    ],
    metrics: {
      numClasses: 13,
      merchantGroupedValAccuracy: 85.23,
      merchantGroupedLockedTestAccuracy: 86.07,
      lockedUnseenAccuracy: 90.43,
      realWorldBenchmarkAccuracy: 95.31,
    },
    rollbackSupported: true,
  },
  {
    modelId: 'quantra-copilot-nlu',
    version: '1.0.0',
    task: 'copilot_nlu',
    assetPath: '/models/quantra-copilot-nlu.json',
    runtime: 'tfidf-logreg-json',
    sizeBytes: 531456,
    licenseStatus: 'verified',
    trainingSources: ['scripts/datasets/copilot_nlu/build_and_train_copilot_nlu.py (Quantra First-Party)'],
    metrics: {
      numClasses: 17,
      groupedValAccuracy: 68.75,
      groupedLockedTestAccuracy: 52.2,
    },
    rollbackSupported: true,
  },
  {
    modelId: 'quantra-nutrition-ocr',
    version: '7.0.0',
    task: 'nutrition_ocr',
    assetPath: '/tesseract/eng.traineddata.gz',
    runtime: 'tesseract.js',
    sizeBytes: 2937650,
    licenseStatus: 'verified',
    trainingSources: ['tesseract-ocr/tessdata_fast (Apache-2.0)'],
    metrics: {
      parserUnitTestsPassed: '4/4',
    },
    rollbackSupported: true,
  },
];

export function getModelManifest(modelId: string): LocalModelManifest | undefined {
  return QUANTRA_MODEL_REGISTRY.find((m) => m.modelId === modelId);
}

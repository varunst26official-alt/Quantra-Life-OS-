import { VERIFIED_FOOD_DATABASE, calculateFromPer100g } from './nutritionService';

export interface RecognizedFoodItem {
  id: string;
  foodName: string;
  category: string;
  estimatedQuantity: string;
  estimatedGrams: number;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fiberGrams?: number;
  preparationMethod: string;
  confidence: 'low' | 'medium' | 'high';
  estimationNotes: string;
}

export interface FoodVisionAnalysisResult {
  success: boolean;
  provider?: string;
  items: RecognizedFoodItem[];
  disclaimer: string;
  errorMessage?: string;
}

interface TrainedClassNutrition {
  foodName: string;
  category: string;
  defaultGrams: number;
  defaultQuantity: string;
  preparationMethod: string;
  per100g: {
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    fiberGrams?: number;
  };
}

/**
 * Verified per-100g nutrition profiles for all 32 trained classes in
 * quantra-food-classifier.onnx (rajistics/indian_food_images + ethz/food101).
 */
export const TRAINED_FOOD_NUTRITION: Record<string, TrainedClassNutrition> = {
  burger: {
    foodName: 'Burger',
    category: 'Fast Food',
    defaultGrams: 180,
    defaultQuantity: '1 burger (~180g)',
    preparationMethod: 'Grilled / Pan-seared',
    per100g: { calories: 263, proteinGrams: 13.3, carbsGrams: 25.0, fatGrams: 12.1, fiberGrams: 1.5 },
  },
  butter_naan: {
    foodName: 'Butter Naan',
    category: 'Indian Bread',
    defaultGrams: 90,
    defaultQuantity: '1 naan (~90g)',
    preparationMethod: 'Tandoor Baked',
    per100g: { calories: 310, proteinGrams: 8.5, carbsGrams: 50.0, fatGrams: 8.2, fiberGrams: 2.1 },
  },
  chai: {
    foodName: 'Masala Chai / Milk Tea',
    category: 'Beverage',
    defaultGrams: 150,
    defaultQuantity: '1 cup (~150ml)',
    preparationMethod: 'Simmered with Milk',
    per100g: { calories: 58, proteinGrams: 2.0, carbsGrams: 8.0, fatGrams: 2.0, fiberGrams: 0 },
  },
  chapati: {
    foodName: 'Whole Wheat Chapati / Roti',
    category: 'Indian Bread',
    defaultGrams: 70,
    defaultQuantity: '2 chapatis (~70g)',
    preparationMethod: 'Tawa Roasted',
    per100g: { calories: 297, proteinGrams: 9.8, carbsGrams: 55.8, fatGrams: 3.7, fiberGrams: 7.5 },
  },
  chole_bhature: {
    foodName: 'Chole Bhature',
    category: 'Indian Meal',
    defaultGrams: 300,
    defaultQuantity: '1 plate (~300g)',
    preparationMethod: 'Simmered & Deep-fried',
    per100g: { calories: 245, proteinGrams: 6.8, carbsGrams: 30.5, fatGrams: 10.6, fiberGrams: 3.8 },
  },
  dal_makhani: {
    foodName: 'Dal Makhani',
    category: 'Indian Meal',
    defaultGrams: 220,
    defaultQuantity: '1 bowl (~220g)',
    preparationMethod: 'Slow-simmered Lentils',
    per100g: { calories: 156, proteinGrams: 6.5, carbsGrams: 15.8, fatGrams: 7.4, fiberGrams: 4.1 },
  },
  dhokla: {
    foodName: 'Khaman Dhokla',
    category: 'Indian Snack',
    defaultGrams: 120,
    defaultQuantity: '3 pieces (~120g)',
    preparationMethod: 'Steamed',
    per100g: { calories: 152, proteinGrams: 5.8, carbsGrams: 23.0, fatGrams: 4.0, fiberGrams: 2.2 },
  },
  fried_rice: {
    foodName: 'Fried Rice',
    category: 'Rice Meal',
    defaultGrams: 250,
    defaultQuantity: '1 bowl (~250g)',
    preparationMethod: 'Stir-fried',
    per100g: { calories: 168, proteinGrams: 4.2, carbsGrams: 26.5, fatGrams: 4.8, fiberGrams: 1.2 },
  },
  idli: {
    foodName: 'Steamed Idli',
    category: 'South Indian',
    defaultGrams: 120,
    defaultQuantity: '2 idlis (~120g)',
    preparationMethod: 'Steamed',
    per100g: { calories: 130, proteinGrams: 3.8, carbsGrams: 26.5, fatGrams: 0.6, fiberGrams: 1.4 },
  },
  jalebi: {
    foodName: 'Jalebi',
    category: 'Indian Sweet',
    defaultGrams: 80,
    defaultQuantity: '2 pieces (~80g)',
    preparationMethod: 'Deep-fried & Syruped',
    per100g: { calories: 360, proteinGrams: 2.2, carbsGrams: 64.0, fatGrams: 10.8, fiberGrams: 0.6 },
  },
  kaathi_rolls: {
    foodName: 'Kathi Roll / Wrap',
    category: 'Indian Street Food',
    defaultGrams: 200,
    defaultQuantity: '1 roll (~200g)',
    preparationMethod: 'Griddle Wrapped',
    per100g: { calories: 220, proteinGrams: 9.5, carbsGrams: 26.0, fatGrams: 8.5, fiberGrams: 2.0 },
  },
  kadai_paneer: {
    foodName: 'Kadai Paneer',
    category: 'Indian Curry',
    defaultGrams: 200,
    defaultQuantity: '1 bowl (~200g)',
    preparationMethod: 'Pan-cooked Curry',
    per100g: { calories: 215, proteinGrams: 10.8, carbsGrams: 7.5, fatGrams: 15.8, fiberGrams: 1.6 },
  },
  kulfi: {
    foodName: 'Kulfi',
    category: 'Dessert',
    defaultGrams: 80,
    defaultQuantity: '1 stick (~80g)',
    preparationMethod: 'Frozen Dairy',
    per100g: { calories: 225, proteinGrams: 5.5, carbsGrams: 25.0, fatGrams: 11.5, fiberGrams: 0 },
  },
  masala_dosa: {
    foodName: 'Masala Dosa',
    category: 'South Indian',
    defaultGrams: 180,
    defaultQuantity: '1 masala dosa (~180g)',
    preparationMethod: 'Griddle Roasted',
    per100g: { calories: 195, proteinGrams: 4.2, carbsGrams: 28.0, fatGrams: 7.2, fiberGrams: 2.3 },
  },
  momos: {
    foodName: 'Steamed Momos / Dumplings',
    category: 'Snack / Meal',
    defaultGrams: 160,
    defaultQuantity: '6 pieces (~160g)',
    preparationMethod: 'Steamed',
    per100g: { calories: 165, proteinGrams: 7.2, carbsGrams: 24.5, fatGrams: 4.2, fiberGrams: 1.5 },
  },
  paani_puri: {
    foodName: 'Pani Puri',
    category: 'Indian Snack',
    defaultGrams: 140,
    defaultQuantity: '6 puris (~140g)',
    preparationMethod: 'Crisp & Spiced Water',
    per100g: { calories: 185, proteinGrams: 3.4, carbsGrams: 29.0, fatGrams: 6.2, fiberGrams: 2.1 },
  },
  pakode: {
    foodName: 'Pakora / Pakode',
    category: 'Indian Snack',
    defaultGrams: 100,
    defaultQuantity: '4–5 pieces (~100g)',
    preparationMethod: 'Deep-fried',
    per100g: { calories: 285, proteinGrams: 6.2, carbsGrams: 28.0, fatGrams: 16.5, fiberGrams: 3.0 },
  },
  pav_bhaji: {
    foodName: 'Pav Bhaji',
    category: 'Indian Meal',
    defaultGrams: 280,
    defaultQuantity: '1 plate (~280g)',
    preparationMethod: 'Simmered & Buttered',
    per100g: { calories: 190, proteinGrams: 4.6, carbsGrams: 26.2, fatGrams: 7.4, fiberGrams: 2.9 },
  },
  pizza: {
    foodName: 'Pizza',
    category: 'Fast Food',
    defaultGrams: 150,
    defaultQuantity: '2 slices (~150g)',
    preparationMethod: 'Baked',
    per100g: { calories: 266, proteinGrams: 11.4, carbsGrams: 33.3, fatGrams: 9.7, fiberGrams: 2.3 },
  },
  samosa: {
    foodName: 'Samosa',
    category: 'Indian Snack',
    defaultGrams: 100,
    defaultQuantity: '2 samosas (~100g)',
    preparationMethod: 'Deep-fried',
    per100g: { calories: 262, proteinGrams: 4.5, carbsGrams: 29.5, fatGrams: 14.0, fiberGrams: 2.4 },
  },
  caesar_salad: {
    foodName: 'Caesar Salad',
    category: 'Salad',
    defaultGrams: 200,
    defaultQuantity: '1 bowl (~200g)',
    preparationMethod: 'Fresh Tossed',
    per100g: { calories: 145, proteinGrams: 6.5, carbsGrams: 6.8, fatGrams: 10.4, fiberGrams: 1.8 },
  },
  club_sandwich: {
    foodName: 'Club Sandwich',
    category: 'Sandwich',
    defaultGrams: 220,
    defaultQuantity: '1 sandwich (~220g)',
    preparationMethod: 'Toasted',
    per100g: { calories: 235, proteinGrams: 12.2, carbsGrams: 22.5, fatGrams: 10.6, fiberGrams: 1.8 },
  },
  donuts: {
    foodName: 'Donuts',
    category: 'Bakery / Dessert',
    defaultGrams: 75,
    defaultQuantity: '1 donut (~75g)',
    preparationMethod: 'Fried & Glazed',
    per100g: { calories: 412, proteinGrams: 5.0, carbsGrams: 49.0, fatGrams: 22.0, fiberGrams: 1.4 },
  },
  french_fries: {
    foodName: 'French Fries',
    category: 'Sides',
    defaultGrams: 120,
    defaultQuantity: '1 medium (~120g)',
    preparationMethod: 'Fried',
    per100g: { calories: 312, proteinGrams: 3.4, carbsGrams: 41.4, fatGrams: 14.7, fiberGrams: 3.8 },
  },
  grilled_salmon: {
    foodName: 'Grilled Salmon',
    category: 'Protein',
    defaultGrams: 160,
    defaultQuantity: '1 fillet (~160g)',
    preparationMethod: 'Grilled',
    per100g: { calories: 206, proteinGrams: 22.1, carbsGrams: 0, fatGrams: 12.4, fiberGrams: 0 },
  },
  hamburger: {
    foodName: 'Hamburger',
    category: 'Fast Food',
    defaultGrams: 180,
    defaultQuantity: '1 burger (~180g)',
    preparationMethod: 'Grilled',
    per100g: { calories: 254, proteinGrams: 13.5, carbsGrams: 24.5, fatGrams: 11.2, fiberGrams: 1.4 },
  },
  ice_cream: {
    foodName: 'Ice Cream',
    category: 'Dessert',
    defaultGrams: 100,
    defaultQuantity: '1 scoop (~100g)',
    preparationMethod: 'Frozen',
    per100g: { calories: 207, proteinGrams: 3.5, carbsGrams: 23.6, fatGrams: 11.0, fiberGrams: 0.7 },
  },
  omelette: {
    foodName: 'Omelette',
    category: 'Breakfast / Protein',
    defaultGrams: 120,
    defaultQuantity: '2-egg omelette (~120g)',
    preparationMethod: 'Pan-cooked',
    per100g: { calories: 154, proteinGrams: 10.6, carbsGrams: 1.2, fatGrams: 11.7, fiberGrams: 0 },
  },
  pancakes: {
    foodName: 'Pancakes',
    category: 'Breakfast',
    defaultGrams: 150,
    defaultQuantity: '2 pancakes (~150g)',
    preparationMethod: 'Griddle Cooked',
    per100g: { calories: 227, proteinGrams: 6.4, carbsGrams: 28.3, fatGrams: 9.7, fiberGrams: 1.1 },
  },
  spaghetti_bolognese: {
    foodName: 'Spaghetti Bolognese',
    category: 'Pasta / Meal',
    defaultGrams: 260,
    defaultQuantity: '1 bowl (~260g)',
    preparationMethod: 'Boiled & Simmered',
    per100g: { calories: 138, proteinGrams: 7.5, carbsGrams: 16.5, fatGrams: 4.5, fiberGrams: 1.6 },
  },
  steak: {
    foodName: 'Grilled Steak',
    category: 'Protein',
    defaultGrams: 180,
    defaultQuantity: '1 portion (~180g)',
    preparationMethod: 'Grilled / Seared',
    per100g: { calories: 242, proteinGrams: 26.5, carbsGrams: 0, fatGrams: 14.5, fiberGrams: 0 },
  },
  waffles: {
    foodName: 'Waffles',
    category: 'Breakfast',
    defaultGrams: 120,
    defaultQuantity: '1–2 waffles (~120g)',
    preparationMethod: 'Waffle Iron',
    per100g: { calories: 291, proteinGrams: 7.9, carbsGrams: 33.0, fatGrams: 14.1, fiberGrams: 1.7 },
  },
  // Tamil Nadu & South Indian Trained Dishes
  biryani: {
    foodName: 'Biryani (Chicken / Mutton / Veg)',
    category: 'South Indian Meal',
    defaultGrams: 300,
    defaultQuantity: '1 plate (~300g)',
    preparationMethod: 'Dum Cooked',
    per100g: { calories: 165, proteinGrams: 9.4, carbsGrams: 18.2, fatGrams: 5.8, fiberGrams: 1.1 },
  },
  medu_vada: {
    foodName: 'Medu Vada',
    category: 'Tamil Nadu / South Indian',
    defaultGrams: 90,
    defaultQuantity: '2 vadas (~90g)',
    preparationMethod: 'Deep-fried Urad Dal',
    per100g: { calories: 270, proteinGrams: 8.4, carbsGrams: 31.5, fatGrams: 12.2, fiberGrams: 3.4 },
  },
  ven_pongal: {
    foodName: 'Ven Pongal (Ghee Pongal)',
    category: 'Tamil Nadu Breakfast',
    defaultGrams: 220,
    defaultQuantity: '1 bowl (~220g)',
    preparationMethod: 'Pressure Cooked with Ghee & Pepper',
    per100g: { calories: 168, proteinGrams: 4.5, carbsGrams: 24.0, fatGrams: 5.8, fiberGrams: 1.5 },
  },
  uttapam: {
    foodName: 'Onion / Veg Uttapam',
    category: 'Tamil Nadu / South Indian',
    defaultGrams: 160,
    defaultQuantity: '1 thick uttapam (~160g)',
    preparationMethod: 'Griddle Roasted',
    per100g: { calories: 175, proteinGrams: 4.6, carbsGrams: 30.2, fatGrams: 3.8, fiberGrams: 2.0 },
  },
  parotta: {
    foodName: 'Madurai / Malabar Parotta',
    category: 'Tamil Nadu Bread',
    defaultGrams: 120,
    defaultQuantity: '2 parottas (~120g)',
    preparationMethod: 'Flaky Griddle Layered',
    per100g: { calories: 325, proteinGrams: 6.8, carbsGrams: 46.5, fatGrams: 12.4, fiberGrams: 1.8 },
  },
  curd_rice: {
    foodName: 'Curd Rice (Thayir Sadam)',
    category: 'Tamil Nadu Meal',
    defaultGrams: 220,
    defaultQuantity: '1 bowl (~220g)',
    preparationMethod: 'Tempered Yogurt Rice',
    per100g: { calories: 118, proteinGrams: 3.6, carbsGrams: 19.5, fatGrams: 2.8, fiberGrams: 0.5 },
  },
  upma: {
    foodName: 'Rava Upma',
    category: 'Tamil Nadu Breakfast',
    defaultGrams: 200,
    defaultQuantity: '1 bowl (~200g)',
    preparationMethod: 'Roasted Semolina Simmered',
    per100g: { calories: 145, proteinGrams: 3.8, carbsGrams: 23.0, fatGrams: 4.2, fiberGrams: 1.6 },
  },
  appam: {
    foodName: 'Appam (Hoppers)',
    category: 'South Indian Breakfast',
    defaultGrams: 110,
    defaultQuantity: '2 appams (~110g)',
    preparationMethod: 'Fermented Rice Pancake',
    per100g: { calories: 158, proteinGrams: 3.1, carbsGrams: 30.5, fatGrams: 2.4, fiberGrams: 0.9 },
  },
  sambar: {
    foodName: 'Tamil Nadu Vegetable Sambar',
    category: 'Tamil Nadu / South Indian',
    defaultGrams: 200,
    defaultQuantity: '1 bowl (~200g)',
    preparationMethod: 'Tamarind & Toor Dal Stew',
    per100g: { calories: 68, proteinGrams: 3.2, carbsGrams: 9.8, fatGrams: 1.8, fiberGrams: 2.4 },
  },
  chicken_65: {
    foodName: 'Chicken 65 (Chennai Style)',
    category: 'Tamil Nadu Protein',
    defaultGrams: 150,
    defaultQuantity: '1 plate (~150g)',
    preparationMethod: 'Spiced & Fried',
    per100g: { calories: 238, proteinGrams: 21.5, carbsGrams: 8.2, fatGrams: 13.0, fiberGrams: 0.6 },
  },
};

interface ModelMetadata {
  modelName: string;
  valTop1Accuracy: number;
  valTop3Accuracy: number;
  rawLabels: string[];
  labels: string[];
}

let cachedOnnxSession: any = null;
let cachedMetadata: ModelMetadata | null = null;

async function getOnnxSessionAndMeta() {
  if (cachedOnnxSession && cachedMetadata) {
    return { session: cachedOnnxSession, meta: cachedMetadata };
  }

  const ort = await import('onnxruntime-web');
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';
  ort.env.wasm.wasmPaths = `${origin}/ort/`;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;

  const [metaRes, session] = await Promise.all([
    fetch(`${origin}/models/quantra-food-labels.json`),
    ort.InferenceSession.create(`${origin}/models/quantra-food-classifier.onnx`, {
      executionProviders: ['wasm'],
    }),
  ]);

  if (!metaRes.ok) {
    throw new Error('Could not load local food labels metadata');
  }
  const meta = (await metaRes.json()) as ModelMetadata;
  cachedOnnxSession = session;
  cachedMetadata = meta;
  return { session, meta };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load food image'));
    img.src = src;
  });
}

function imageToNormalizedNCHWTensor(img: HTMLImageElement): Float32Array {
  const size = 224;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Center-crop square before scaling to 224x224 (matches torchvision Resize+CenterCrop)
  const minSide = Math.min(img.width, img.height);
  const sx = Math.max(0, (img.width - minSide) / 2);
  const sy = Math.max(0, (img.height - minSide) / 2);
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  const { data } = ctx.getImageData(0, 0, size, size);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const floatData = new Float32Array(3 * size * size);
  const planeSize = size * size;

  for (let i = 0; i < planeSize; i++) {
    const r = data[i * 4] / 255;
    const g = data[i * 4 + 1] / 255;
    const b = data[i * 4 + 2] / 255;
    floatData[i] = (r - mean[0]) / std[0];
    floatData[planeSize + i] = (g - mean[1]) / std[1];
    floatData[2 * planeSize + i] = (b - mean[2]) / std[2];
  }
  return floatData;
}

function softmax(logits: Float32Array): number[] {
  let maxVal = -Infinity;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }
  const exps = new Array<number>(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const v = Math.exp(logits[i] - maxVal);
    exps[i] = v;
    sum += v;
  }
  return exps.map((v) => v / (sum || 1));
}

function matchHintToVerifiedFoods(mealHint: string): RecognizedFoodItem[] {
  const hint = mealHint.trim().toLowerCase();
  if (!hint) return [];
  const matches: RecognizedFoodItem[] = [];
  for (const item of VERIFIED_FOOD_DATABASE) {
    const tokens = item.name.toLowerCase().split(/[\s/()]+/).filter((t) => t.length > 2);
    if (tokens.some((t) => hint.includes(t))) {
      const calc = calculateFromPer100g(item.per100g, item.defaultServingGrams);
      matches.push({
        id: `local_hint_${item.id}_${Date.now()}`,
        foodName: item.name,
        category: item.category,
        estimatedQuantity: item.defaultServingLabel,
        estimatedGrams: item.defaultServingGrams,
        calories: calc.calories,
        proteinGrams: calc.proteinGrams,
        carbsGrams: calc.carbsGrams,
        fatGrams: calc.fatGrams,
        fiberGrams: calc.fiberGrams,
        preparationMethod: 'Standard preparation',
        confidence: 'medium',
        estimationNotes: `Matched your meal hint using verified ${item.source} values — adjust grams if needed.`,
      });
    }
  }
  return matches;
}

export async function fileToCompressedDataUrl(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * 100% Offline In-App Food Photo Recognition using our custom-trained
 * EfficientNet-B0 ONNX model (rajistics/indian_food_images + ethz/food101).
 */
export async function analyzeFoodPhotos(params: {
  images: string[];
  mealHint?: string;
}): Promise<FoodVisionAnalysisResult> {
  if (!params.images || params.images.length === 0) {
    return {
      success: false,
      items: [],
      disclaimer: 'Please upload or capture at least one food photo.',
      errorMessage: 'No image provided.',
    };
  }

  try {
    const ort = await import('onnxruntime-web');
    const { session, meta } = await getOnnxSessionAndMeta();
    const collectedItems: RecognizedFoodItem[] = [];
    const seenNames = new Set<string>();

    if (params.mealHint) {
      for (const hItem of matchHintToVerifiedFoods(params.mealHint)) {
        if (!seenNames.has(hItem.foodName)) {
          seenNames.add(hItem.foodName);
          collectedItems.push(hItem);
        }
      }
    }

    for (let imgIdx = 0; imgIdx < Math.min(3, params.images.length); imgIdx++) {
      const imgEl = await loadImageElement(params.images[imgIdx]);
      const inputData = imageToNormalizedNCHWTensor(imgEl);
      const tensor = new ort.Tensor('float32', inputData, [1, 3, 224, 224]);
      const outputs = await session.run({ input: tensor });
      const logits = outputs.logits.data as Float32Array;
      const probs = softmax(logits);

      const ranked = probs
        .map((prob, idx) => ({
          rawLabel: meta.rawLabels[idx],
          displayLabel: meta.labels[idx],
          prob,
        }))
        .sort((a, b) => b.prob - a.prob);

      const top = ranked[0];
      const runnerUp = ranked[1];
      const spec = TRAINED_FOOD_NUTRITION[top.rawLabel];
      const confidence: 'low' | 'medium' | 'high' =
        top.prob >= 0.55 ? 'high' : top.prob >= 0.25 ? 'medium' : 'low';

      if (spec && !seenNames.has(spec.foodName)) {
        const calc = calculateFromPer100g(spec.per100g, spec.defaultGrams);
        seenNames.add(spec.foodName);
        collectedItems.push({
          id: `onnx_${imgIdx}_${top.rawLabel}_${Date.now()}`,
          foodName: spec.foodName,
          category: spec.category,
          estimatedQuantity: spec.defaultQuantity,
          estimatedGrams: spec.defaultGrams,
          calories: calc.calories,
          proteinGrams: calc.proteinGrams,
          carbsGrams: calc.carbsGrams,
          fatGrams: calc.fatGrams,
          fiberGrams: calc.fiberGrams,
          preparationMethod: spec.preparationMethod,
          confidence,
          estimationNotes: `Local FoodNet (${Math.round(top.prob * 100)}% ${top.displayLabel}; next: ${runnerUp?.displayLabel || 'n/a'} ${Math.round((runnerUp?.prob || 0) * 100)}%). Confirm portion grams before saving.`,
        });
      }
    }

    return {
      success: true,
      provider: `${meta.modelName} (Val Top-1: ${meta.valTop1Accuracy}% · Top-3: ${meta.valTop3Accuracy}%)`,
      items: collectedItems,
      disclaimer:
        '100% offline on-device recognition trained on Indian Food & Food-101 datasets. Photo nutrition is an estimate — verify portion grams before saving.',
    };
  } catch (err: any) {
    return {
      success: false,
      items: [],
      disclaimer: 'On-device ONNX food vision failed to initialize.',
      errorMessage: err?.message || 'Unable to run local ONNX food classifier.',
    };
  }
}

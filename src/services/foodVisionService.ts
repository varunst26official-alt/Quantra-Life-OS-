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

interface LocalFoodSpec {
  keywords: string[];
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

const LOCAL_IMAGENET_FOOD_MAP: LocalFoodSpec[] = [
  {
    keywords: ['pizza'],
    foodName: 'Pizza (Cheese / Mixed Topping)',
    category: 'Baked / Fast Food',
    defaultGrams: 150,
    defaultQuantity: '2 slices (~150g)',
    preparationMethod: 'Baked',
    per100g: { calories: 266, proteinGrams: 11.4, carbsGrams: 33.3, fatGrams: 9.7, fiberGrams: 2.3 },
  },
  {
    keywords: ['cheeseburger', 'hamburger'],
    foodName: 'Burger / Cheeseburger',
    category: 'Fast Food',
    defaultGrams: 180,
    defaultQuantity: '1 burger (~180g)',
    preparationMethod: 'Grilled / Pan-seared',
    per100g: { calories: 263, proteinGrams: 13.3, carbsGrams: 25.0, fatGrams: 12.1, fiberGrams: 1.5 },
  },
  {
    keywords: ['burrito', 'taco'],
    foodName: 'Wrap / Burrito / Roll',
    category: 'Mixed Meal',
    defaultGrams: 220,
    defaultQuantity: '1 wrap (~220g)',
    preparationMethod: 'Grilled / Wrapped',
    per100g: { calories: 206, proteinGrams: 9.2, carbsGrams: 26.4, fatGrams: 7.0, fiberGrams: 3.1 },
  },
  {
    keywords: ['carbonara', 'spaghetti', 'pasta', 'noodle'],
    foodName: 'Pasta / Noodles Dish',
    category: 'Grains / Meal',
    defaultGrams: 220,
    defaultQuantity: '1 bowl (~220g)',
    preparationMethod: 'Boiled & Tossed',
    per100g: { calories: 158, proteinGrams: 5.8, carbsGrams: 25.1, fatGrams: 3.8, fiberGrams: 1.8 },
  },
  {
    keywords: ['french loaf', 'bagel', 'croissant', 'pretzel', 'toast', 'bakery'],
    foodName: 'Bread / Bakery Item',
    category: 'Bakery',
    defaultGrams: 75,
    defaultQuantity: '2 slices / 1 piece (~75g)',
    preparationMethod: 'Baked',
    per100g: { calories: 274, proteinGrams: 8.9, carbsGrams: 49.0, fatGrams: 4.5, fiberGrams: 3.2 },
  },
  {
    keywords: ['soup bowl', 'consomme', 'hot pot', 'stew'],
    foodName: 'Soup / Curry Bowl',
    category: 'Bowl Meal',
    defaultGrams: 250,
    defaultQuantity: '1 bowl (~250g)',
    preparationMethod: 'Simmered',
    per100g: { calories: 85, proteinGrams: 4.2, carbsGrams: 10.5, fatGrams: 2.8, fiberGrams: 2.0 },
  },
  {
    keywords: ['espresso', 'coffee', 'cup', 'mug'],
    foodName: 'Coffee / Milk Beverage',
    category: 'Beverage',
    defaultGrams: 200,
    defaultQuantity: '1 cup (~200ml)',
    preparationMethod: 'Brewed',
    per100g: { calories: 42, proteinGrams: 2.1, carbsGrams: 4.8, fatGrams: 1.6, fiberGrams: 0 },
  },
  {
    keywords: ['ice cream', 'ice lolly', 'gelato'],
    foodName: 'Ice Cream / Frozen Dessert',
    category: 'Dessert',
    defaultGrams: 100,
    defaultQuantity: '1 scoop (~100g)',
    preparationMethod: 'Frozen',
    per100g: { calories: 207, proteinGrams: 3.5, carbsGrams: 23.6, fatGrams: 11.0, fiberGrams: 0.7 },
  },
  {
    keywords: ['orange', 'lemon'],
    foodName: 'Orange / Citrus Fruit',
    category: 'Fruit',
    defaultGrams: 130,
    defaultQuantity: '1 medium (~130g)',
    preparationMethod: 'Fresh / Raw',
    per100g: { calories: 47, proteinGrams: 0.9, carbsGrams: 11.8, fatGrams: 0.1, fiberGrams: 2.4 },
  },
  {
    keywords: ['granny smith', 'apple', 'pomegranate', 'fig', 'strawberry', 'pineapple'],
    foodName: 'Fresh Fruit',
    category: 'Fruit',
    defaultGrams: 150,
    defaultQuantity: '1 medium (~150g)',
    preparationMethod: 'Fresh / Raw',
    per100g: { calories: 52, proteinGrams: 0.4, carbsGrams: 13.8, fatGrams: 0.2, fiberGrams: 2.4 },
  },
  {
    keywords: ['broccoli', 'cauliflower', 'bell pepper', 'cucumber', 'zucchini', 'mushroom', 'cabbage'],
    foodName: 'Mixed Vegetables / Salad',
    category: 'Vegetables',
    defaultGrams: 150,
    defaultQuantity: '1 bowl (~150g)',
    preparationMethod: 'Raw / Steamed',
    per100g: { calories: 34, proteinGrams: 2.4, carbsGrams: 6.2, fatGrams: 0.3, fiberGrams: 2.8 },
  },
  {
    keywords: ['mashed potato', 'french fries'],
    foodName: 'Cooked Potatoes',
    category: 'Sides',
    defaultGrams: 150,
    defaultQuantity: '1 serving (~150g)',
    preparationMethod: 'Cooked',
    per100g: { calories: 113, proteinGrams: 2.0, carbsGrams: 17.5, fatGrams: 4.0, fiberGrams: 1.8 },
  },
  {
    keywords: ['meat loaf', 'rotisserie', 'drumstick', 'steak'],
    foodName: 'Cooked Meat / Poultry Portion',
    category: 'Protein',
    defaultGrams: 150,
    defaultQuantity: '1 portion (~150g)',
    preparationMethod: 'Roasted / Grilled',
    per100g: { calories: 195, proteinGrams: 26.0, carbsGrams: 1.5, fatGrams: 9.0, fiberGrams: 0 },
  },
];

let cachedMobileNetModel: any = null;

async function getLocalMobileNetModel() {
  if (cachedMobileNetModel) return cachedMobileNetModel;
  const tf = await import('@tensorflow/tfjs');
  await tf.ready();
  const mobilenet = await import('@tensorflow-models/mobilenet');
  cachedMobileNetModel = await mobilenet.load({ version: 2, alpha: 0.5 });
  return cachedMobileNetModel;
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
 * 100% In-App On-Device Food Photo Recognition (TensorFlow.js MobileNet v2).
 * Requires zero API keys, zero Ollama, and works offline in Web & Capacitor APK.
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
    const model = await getLocalMobileNetModel();
    const collectedItems: RecognizedFoodItem[] = [];
    const seenNames = new Set<string>();

    // First include any verified foods explicitly named in user's hint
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
      const predictions: Array<{ className: string; probability: number }> =
        await model.classify(imgEl, 5);

      let matchedThisImage = false;
      for (const pred of predictions) {
        const clsLower = pred.className.toLowerCase();
        const confidence: 'low' | 'medium' | 'high' =
          pred.probability >= 0.45 ? 'high' : pred.probability >= 0.18 ? 'medium' : 'low';

        // Check VERIFIED_FOOD_DATABASE first (e.g. banana)
        for (const vf of VERIFIED_FOOD_DATABASE) {
          const firstWord = vf.name.toLowerCase().split(/[\s/(]/)[0];
          if (firstWord.length > 3 && clsLower.includes(firstWord) && !seenNames.has(vf.name)) {
            const calc = calculateFromPer100g(vf.per100g, vf.defaultServingGrams);
            seenNames.add(vf.name);
            collectedItems.push({
              id: `tfjs_${imgIdx}_${vf.id}_${Date.now()}`,
              foodName: vf.name,
              category: vf.category,
              estimatedQuantity: vf.defaultServingLabel,
              estimatedGrams: vf.defaultServingGrams,
              calories: calc.calories,
              proteinGrams: calc.proteinGrams,
              carbsGrams: calc.carbsGrams,
              fatGrams: calc.fatGrams,
              fiberGrams: calc.fiberGrams,
              preparationMethod: 'On-device visual match',
              confidence,
              estimationNotes: `Detected "${pred.className}" (${Math.round(pred.probability * 100)}%) on-device. Confirm portion grams before saving.`,
            });
            matchedThisImage = true;
            break;
          }
        }
        if (matchedThisImage) break;

        // Check extended ImageNet food map
        const spec = LOCAL_IMAGENET_FOOD_MAP.find((m) =>
          m.keywords.some((kw) => clsLower.includes(kw))
        );
        if (spec && !seenNames.has(spec.foodName)) {
          const calc = calculateFromPer100g(spec.per100g, spec.defaultGrams);
          seenNames.add(spec.foodName);
          collectedItems.push({
            id: `tfjs_${imgIdx}_${Date.now()}_${collectedItems.length}`,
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
            estimationNotes: `Detected "${pred.className}" (${Math.round(pred.probability * 100)}%) locally on-device. Confirm dish & portion size.`,
          });
          matchedThisImage = true;
          break;
        }
      }

      // Honest fallback if MobileNet saw generic dishware (plate/tray) or unrecognized regional dish
      if (!matchedThisImage && collectedItems.length === 0) {
        const topLabel = predictions[0]?.className || 'Plated Meal';
        const topPct = Math.round((predictions[0]?.probability || 0) * 100);
        collectedItems.push({
          id: `tfjs_fallback_${imgIdx}_${Date.now()}`,
          foodName: params.mealHint?.trim() || `Plated Meal (${topLabel})`,
          category: 'Mixed Meal',
          estimatedQuantity: '1 serving (~200g)',
          estimatedGrams: 200,
          calories: 320,
          proteinGrams: 12,
          carbsGrams: 42,
          fatGrams: 10,
          fiberGrams: 4,
          preparationMethod: 'Home / Plated',
          confidence: 'low',
          estimationNotes: `On-device model saw "${topLabel}" (${topPct}%). Please edit the food name and portion grams to match your dish.`,
        });
      }
    }

    return {
      success: true,
      provider: 'On-Device TensorFlow.js (MobileNet v2 · 100% Local)',
      items: collectedItems,
      disclaimer:
        '100% on-device recognition (no data leaves your device). Photo nutrition is an estimate — verify food name and grams before saving.',
    };
  } catch (err: any) {
    return {
      success: false,
      items: [],
      disclaimer: 'On-device photo recognition could not run in this environment.',
      errorMessage: err?.message || 'Unable to run on-device vision model.',
    };
  }
}

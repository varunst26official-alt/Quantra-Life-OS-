import type { MealLogItem, MealType } from '@/types/lifeos';

export interface NutrientMacros {
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fiberGrams?: number;
  sugarsGrams?: number;
  saturatedFatGrams?: number;
  saltGrams?: number;
}

export interface VerifiedFoodItem {
  id: string;
  name: string;
  category: string;
  defaultServingLabel: string;
  defaultServingGrams: number;
  per100g: NutrientMacros;
  source: string;
}

export interface BarcodeProductResult {
  found: boolean;
  barcode: string;
  productName?: string;
  brand?: string;
  imageUrl?: string;
  ingredientsText?: string;
  servingSizeLabel?: string;
  servingSizeGrams?: number;
  per100g?: NutrientMacros;
  perServing?: NutrientMacros;
  nutritionSource?: string;
  incompleteNutrition?: boolean;
  errorMessage?: string;
}

export interface DailyNutritionSummary {
  date: string;
  targetCalories: number;
  consumedCalories: number;
  remainingCalories: number;
  proteinConsumed: number;
  proteinTarget: number;
  carbsConsumed: number;
  carbsTarget: number;
  fatConsumed: number;
  fatTarget: number;
  byMealType: Record<MealType, { calories: number; count: number }>;
}

function round1(val: number): number {
  return Math.round((Number(val) || 0) * 10) / 10;
}

/**
 * Deterministic per-100g calculation:
 * Consumed = (Value per 100g * Consumed grams) / 100
 */
export function calculateFromPer100g(
  per100g: NutrientMacros,
  consumedGrams: number
): NutrientMacros {
  const g = Math.max(0, Number(consumedGrams) || 0);
  const factor = g / 100;
  return {
    calories: Math.round(per100g.calories * factor),
    proteinGrams: round1(per100g.proteinGrams * factor),
    carbsGrams: round1(per100g.carbsGrams * factor),
    fatGrams: round1(per100g.fatGrams * factor),
    fiberGrams: per100g.fiberGrams != null ? round1(per100g.fiberGrams * factor) : undefined,
    sugarsGrams: per100g.sugarsGrams != null ? round1(per100g.sugarsGrams * factor) : undefined,
    saturatedFatGrams:
      per100g.saturatedFatGrams != null ? round1(per100g.saturatedFatGrams * factor) : undefined,
    saltGrams: per100g.saltGrams != null ? round1(per100g.saltGrams * factor) : undefined,
  };
}

/**
 * Deterministic per-serving calculation (never mixes per-100g and per-serving).
 */
export function calculateFromServing(
  perServing: NutrientMacros,
  servings: number
): NutrientMacros {
  const count = Math.max(0, Number(servings) || 0);
  return {
    calories: Math.round(perServing.calories * count),
    proteinGrams: round1(perServing.proteinGrams * count),
    carbsGrams: round1(perServing.carbsGrams * count),
    fatGrams: round1(perServing.fatGrams * count),
    fiberGrams: perServing.fiberGrams != null ? round1(perServing.fiberGrams * count) : undefined,
  };
}

export function summarizeDailyNutrition(params: {
  mealLogs: MealLogItem[];
  targetCalories: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  date?: string;
}): DailyNutritionSummary {
  const targetDate = params.date || new Date().toISOString().split('T')[0];
  const dayMeals = params.mealLogs.filter((m) => m.date === targetDate);

  const byMealType: Record<MealType, { calories: number; count: number }> = {
    BREAKFAST: { calories: 0, count: 0 },
    LUNCH: { calories: 0, count: 0 },
    DINNER: { calories: 0, count: 0 },
    SNACK: { calories: 0, count: 0 },
  };

  let consumedCalories = 0;
  let proteinConsumed = 0;
  let carbsConsumed = 0;
  let fatConsumed = 0;

  for (const m of dayMeals) {
    const cal = Math.max(0, Number(m.calories) || 0);
    consumedCalories += cal;
    proteinConsumed += Math.max(0, Number(m.proteinGrams) || 0);
    carbsConsumed += Math.max(0, Number(m.carbsGrams) || 0);
    fatConsumed += Math.max(0, Number(m.fatGrams) || 0);
    if (byMealType[m.mealType]) {
      byMealType[m.mealType].calories += cal;
      byMealType[m.mealType].count += 1;
    }
  }

  return {
    date: targetDate,
    targetCalories: Math.max(0, Number(params.targetCalories) || 0),
    consumedCalories: Math.round(consumedCalories),
    remainingCalories: Math.round((Number(params.targetCalories) || 0) - consumedCalories),
    proteinConsumed: round1(proteinConsumed),
    proteinTarget: Math.max(0, Number(params.proteinTarget) || 0),
    carbsConsumed: round1(carbsConsumed),
    carbsTarget: Math.max(0, Number(params.carbsTarget) || 0),
    fatConsumed: round1(fatConsumed),
    fatTarget: Math.max(0, Number(params.fatTarget) || 0),
    byMealType,
  };
}

export const VERIFIED_FOOD_DATABASE: VerifiedFoodItem[] = [
  {
    id: 'idli_steamed',
    name: 'Steamed Idli',
    category: 'South Indian',
    defaultServingLabel: '2 idlis (120g)',
    defaultServingGrams: 120,
    per100g: { calories: 130, proteinGrams: 3.8, carbsGrams: 26.5, fatGrams: 0.6, fiberGrams: 1.4 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'masala_dosa',
    name: 'Masala Dosa (with Potato Filling)',
    category: 'South Indian',
    defaultServingLabel: '1 masala dosa (180g)',
    defaultServingGrams: 180,
    per100g: { calories: 195, proteinGrams: 4.2, carbsGrams: 28.0, fatGrams: 7.2, fiberGrams: 2.3 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'plain_dosa',
    name: 'Plain Dosa',
    category: 'South Indian',
    defaultServingLabel: '1 dosa (100g)',
    defaultServingGrams: 100,
    per100g: { calories: 168, proteinGrams: 3.9, carbsGrams: 29.0, fatGrams: 3.7, fiberGrams: 1.5 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'sambar',
    name: 'Vegetable Sambar',
    category: 'South Indian',
    defaultServingLabel: '1 bowl (200g)',
    defaultServingGrams: 200,
    per100g: { calories: 68, proteinGrams: 3.2, carbsGrams: 9.8, fatGrams: 1.8, fiberGrams: 2.4 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'medu_vada',
    name: 'Medu Vada',
    category: 'Tamil Nadu / South Indian',
    defaultServingLabel: '2 vadas (90g)',
    defaultServingGrams: 90,
    per100g: { calories: 270, proteinGrams: 8.4, carbsGrams: 31.5, fatGrams: 12.2, fiberGrams: 3.4 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'ven_pongal',
    name: 'Ven Pongal (Ghee Pongal)',
    category: 'Tamil Nadu Breakfast',
    defaultServingLabel: '1 bowl (220g)',
    defaultServingGrams: 220,
    per100g: { calories: 168, proteinGrams: 4.5, carbsGrams: 24.0, fatGrams: 5.8, fiberGrams: 1.5 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'uttapam',
    name: 'Onion / Veg Uttapam',
    category: 'Tamil Nadu / South Indian',
    defaultServingLabel: '1 uttapam (160g)',
    defaultServingGrams: 160,
    per100g: { calories: 175, proteinGrams: 4.6, carbsGrams: 30.2, fatGrams: 3.8, fiberGrams: 2.0 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'parotta',
    name: 'Madurai / Malabar Parotta',
    category: 'Tamil Nadu Bread',
    defaultServingLabel: '2 parottas (120g)',
    defaultServingGrams: 120,
    per100g: { calories: 325, proteinGrams: 6.8, carbsGrams: 46.5, fatGrams: 12.4, fiberGrams: 1.8 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'curd_rice',
    name: 'Curd Rice (Thayir Sadam)',
    category: 'Tamil Nadu Meal',
    defaultServingLabel: '1 bowl (220g)',
    defaultServingGrams: 220,
    per100g: { calories: 118, proteinGrams: 3.6, carbsGrams: 19.5, fatGrams: 2.8, fiberGrams: 0.5 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'upma',
    name: 'Rava Upma',
    category: 'Tamil Nadu Breakfast',
    defaultServingLabel: '1 bowl (200g)',
    defaultServingGrams: 200,
    per100g: { calories: 145, proteinGrams: 3.8, carbsGrams: 23.0, fatGrams: 4.2, fiberGrams: 1.6 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'appam',
    name: 'Appam (Hoppers)',
    category: 'South Indian Breakfast',
    defaultServingLabel: '2 appams (110g)',
    defaultServingGrams: 110,
    per100g: { calories: 158, proteinGrams: 3.1, carbsGrams: 30.5, fatGrams: 2.4, fiberGrams: 0.9 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'chicken_65',
    name: 'Chicken 65 (Chennai Style)',
    category: 'Tamil Nadu Protein',
    defaultServingLabel: '1 plate (150g)',
    defaultServingGrams: 150,
    per100g: { calories: 238, proteinGrams: 21.5, carbsGrams: 8.2, fatGrams: 13.0, fiberGrams: 0.6 },
    source: 'IFCT Composite Meal Estimate',
  },
  {
    id: 'chapati_roti',
    name: 'Whole Wheat Chapati / Roti',
    category: 'Indian Bread',
    defaultServingLabel: '2 chapatis (70g)',
    defaultServingGrams: 70,
    per100g: { calories: 297, proteinGrams: 9.8, carbsGrams: 55.8, fatGrams: 3.7, fiberGrams: 7.5 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'cooked_white_rice',
    name: 'Cooked White Rice',
    category: 'Grains',
    defaultServingLabel: '1 cup (150g)',
    defaultServingGrams: 150,
    per100g: { calories: 130, proteinGrams: 2.7, carbsGrams: 28.2, fatGrams: 0.3, fiberGrams: 0.4 },
    source: 'USDA FoodData Central',
  },
  {
    id: 'cooked_brown_rice',
    name: 'Cooked Brown Rice',
    category: 'Grains',
    defaultServingLabel: '1 cup (150g)',
    defaultServingGrams: 150,
    per100g: { calories: 112, proteinGrams: 2.6, carbsGrams: 23.5, fatGrams: 0.9, fiberGrams: 1.8 },
    source: 'USDA FoodData Central',
  },
  {
    id: 'chicken_biryani',
    name: 'Chicken Biryani (Home Style)',
    category: 'Indian Meal',
    defaultServingLabel: '1 plate (300g)',
    defaultServingGrams: 300,
    per100g: { calories: 165, proteinGrams: 9.4, carbsGrams: 18.2, fatGrams: 5.8, fiberGrams: 1.1 },
    source: 'IFCT Composite Meal Estimate',
  },
  {
    id: 'dal_tadka',
    name: 'Dal Tadka (Yellow Lentils)',
    category: 'Indian Meal',
    defaultServingLabel: '1 bowl (200g)',
    defaultServingGrams: 200,
    per100g: { calories: 118, proteinGrams: 6.4, carbsGrams: 15.2, fatGrams: 3.6, fiberGrams: 3.8 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'paneer_bhurji',
    name: 'Paneer Bhurji / Grilled Paneer',
    category: 'Protein / Dairy',
    defaultServingLabel: '150g serving',
    defaultServingGrams: 150,
    per100g: { calories: 258, proteinGrams: 16.5, carbsGrams: 4.2, fatGrams: 19.6, fiberGrams: 0.6 },
    source: 'ICMR / IFCT Reference',
  },
  {
    id: 'boiled_egg',
    name: 'Boiled Whole Egg',
    category: 'Protein',
    defaultServingLabel: '2 large eggs (100g)',
    defaultServingGrams: 100,
    per100g: { calories: 155, proteinGrams: 12.6, carbsGrams: 1.1, fatGrams: 10.6, fiberGrams: 0 },
    source: 'USDA FoodData Central',
  },
  {
    id: 'chicken_breast_grilled',
    name: 'Grilled Chicken Breast (Skinless)',
    category: 'Protein',
    defaultServingLabel: '150g portion',
    defaultServingGrams: 150,
    per100g: { calories: 165, proteinGrams: 31.0, carbsGrams: 0, fatGrams: 3.6, fiberGrams: 0 },
    source: 'USDA FoodData Central',
  },
  {
    id: 'rolled_oats',
    name: 'Rolled Oats (Dry)',
    category: 'Breakfast',
    defaultServingLabel: '50g dry oats',
    defaultServingGrams: 50,
    per100g: { calories: 379, proteinGrams: 13.2, carbsGrams: 67.7, fatGrams: 6.5, fiberGrams: 10.1 },
    source: 'USDA FoodData Central',
  },
  {
    id: 'whey_protein',
    name: 'Whey Protein Isolate Powder',
    category: 'Supplements',
    defaultServingLabel: '1 scoop (30g)',
    defaultServingGrams: 30,
    per100g: { calories: 375, proteinGrams: 85.0, carbsGrams: 4.0, fatGrams: 1.5, fiberGrams: 0 },
    source: 'Standard Nutrition Label',
  },
  {
    id: 'greek_yogurt_curd',
    name: 'Plain Curd / Greek Yogurt',
    category: 'Dairy',
    defaultServingLabel: '1 cup (150g)',
    defaultServingGrams: 150,
    per100g: { calories: 73, proteinGrams: 8.2, carbsGrams: 4.0, fatGrams: 2.5, fiberGrams: 0 },
    source: 'USDA FoodData Central',
  },
  {
    id: 'banana',
    name: 'Banana (Ripe)',
    category: 'Fruit',
    defaultServingLabel: '1 medium (118g)',
    defaultServingGrams: 118,
    per100g: { calories: 89, proteinGrams: 1.1, carbsGrams: 22.8, fatGrams: 0.3, fiberGrams: 2.6 },
    source: 'USDA FoodData Central',
  },
  {
    id: 'almonds',
    name: 'Raw Almonds',
    category: 'Nuts & Seeds',
    defaultServingLabel: '15g (~12 almonds)',
    defaultServingGrams: 15,
    per100g: { calories: 579, proteinGrams: 21.2, carbsGrams: 21.6, fatGrams: 49.9, fiberGrams: 12.5 },
    source: 'USDA FoodData Central',
  },
];

export function searchVerifiedFoods(query: string): VerifiedFoodItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return VERIFIED_FOOD_DATABASE.slice(0, 8);
  return VERIFIED_FOOD_DATABASE.filter(
    (item) =>
      item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)
  );
}

export function validateBarcodeFormat(code: string): boolean {
  const cleaned = code.trim();
  // EAN-8 (8), UPC-E (8), UPC-A (12), EAN-13 (13), GTIN-14 (14)
  return /^\d{8}$|^\d{12,14}$/.test(cleaned);
}

export function parseOpenFoodFactsProduct(
  payload: any,
  barcode: string
): BarcodeProductResult {
  if (!payload || payload.status !== 1 || !payload.product) {
    return {
      found: false,
      barcode,
      errorMessage: 'Product not found in Open Food Facts. You can enter nutrition from the package manually.',
    };
  }

  const p = payload.product;
  const n = p.nutriments || {};
  const kcal100 =
    n['energy-kcal_100g'] ??
    (n['energy_100g'] != null ? Math.round(Number(n['energy_100g']) / 4.184) : undefined);

  const hasPer100 = kcal100 != null && Number.isFinite(Number(kcal100));

  const per100g: NutrientMacros | undefined = hasPer100
    ? {
        calories: Math.round(Number(kcal100)),
        proteinGrams: round1(Number(n.proteins_100g ?? 0)),
        carbsGrams: round1(Number(n.carbohydrates_100g ?? 0)),
        fatGrams: round1(Number(n.fat_100g ?? 0)),
        fiberGrams: n.fiber_100g != null ? round1(Number(n.fiber_100g)) : undefined,
        sugarsGrams: n.sugars_100g != null ? round1(Number(n.sugars_100g)) : undefined,
        saturatedFatGrams:
          n['saturated-fat_100g'] != null ? round1(Number(n['saturated-fat_100g'])) : undefined,
        saltGrams: n.salt_100g != null ? round1(Number(n.salt_100g)) : undefined,
      }
    : undefined;

  const kcalServ = n['energy-kcal_serving'];
  const perServing: NutrientMacros | undefined =
    kcalServ != null && Number.isFinite(Number(kcalServ))
      ? {
          calories: Math.round(Number(kcalServ)),
          proteinGrams: round1(Number(n.proteins_serving ?? 0)),
          carbsGrams: round1(Number(n.carbohydrates_serving ?? 0)),
          fatGrams: round1(Number(n.fat_serving ?? 0)),
          fiberGrams: n.fiber_serving != null ? round1(Number(n.fiber_serving)) : undefined,
        }
      : undefined;

  const servingGramsMatch = String(p.serving_size || '').match(/(\d+(?:\.\d+)?)\s*(?:g|ml)/i);
  const servingSizeGrams = servingGramsMatch ? Number(servingGramsMatch[1]) : undefined;

  return {
    found: true,
    barcode,
    productName: p.product_name || p.product_name_en || `Product #${barcode}`,
    brand: p.brands || undefined,
    imageUrl: p.image_front_small_url || p.image_url || undefined,
    ingredientsText: p.ingredients_text || p.ingredients_text_en || undefined,
    servingSizeLabel: p.serving_size || (servingSizeGrams ? `${servingSizeGrams}g` : undefined),
    servingSizeGrams,
    per100g,
    perServing,
    nutritionSource: 'Open Food Facts',
    incompleteNutrition: !per100g && !perServing,
  };
}

const BARCODE_CACHE_KEY = 'quantra_barcode_cache_v1';
const memoryBarcodeCache = new Map<string, BarcodeProductResult>();

function readCachedBarcode(barcode: string): BarcodeProductResult | null {
  if (memoryBarcodeCache.has(barcode)) return memoryBarcodeCache.get(barcode)!;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(BARCODE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, BarcodeProductResult>;
        if (parsed[barcode]) {
          memoryBarcodeCache.set(barcode, parsed[barcode]);
          return parsed[barcode];
        }
      }
    }
  } catch {
    // ignore storage read error
  }
  return null;
}

function writeCachedBarcode(barcode: string, result: BarcodeProductResult): void {
  if (!result.found) return;
  memoryBarcodeCache.set(barcode, result);
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(BARCODE_CACHE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, BarcodeProductResult>) : {};
      parsed[barcode] = result;
      localStorage.setItem(BARCODE_CACHE_KEY, JSON.stringify(parsed));
    }
  } catch {
    // ignore quota error
  }
}

export function saveCustomBarcodeProduct(product: BarcodeProductResult): void {
  if (!product.barcode || !product.productName) return;
  writeCachedBarcode(product.barcode.trim(), { ...product, found: true });
}

export async function lookupBarcodeOnline(barcode: string): Promise<BarcodeProductResult> {
  const cleaned = barcode.trim();
  if (!validateBarcodeFormat(cleaned)) {
    return {
      found: false,
      barcode: cleaned,
      errorMessage: 'Invalid barcode format. Supported: EAN-13, EAN-8, UPC-A, UPC-E (8 or 12–14 digits).',
    };
  }

  const cached = readCachedBarcode(cleaned);
  if (cached) return cached;

  const candidatesToTry = [cleaned];
  // If user typed 12 digits starting with 90... (dropped leading '8' from Indian 890... EAN-13)
  if (/^90\d{10}$/.test(cleaned)) {
    candidatesToTry.push(`8${cleaned}`);
  }
  // If 14-digit GTIN has leading 0 before 890...
  if (/^0890\d{10}$/.test(cleaned)) {
    candidatesToTry.push(cleaned.slice(1));
  }

  // Step 1-3: Open Food Facts (World & India) + Open Products Facts (100% open-source, keyless)
  const openEndpoints = [
    { base: 'https://world.openfoodfacts.org/api/v2/product', source: 'Open Food Facts' },
    { base: 'https://in.openfoodfacts.org/api/v2/product', source: 'Open Food Facts (India)' },
    { base: 'https://world.openproductsfacts.org/api/v2/product', source: 'Open Products Facts' },
  ];

  let bestPartialResult: BarcodeProductResult | null = null;

  for (const candidateCode of candidatesToTry) {
    for (const ep of openEndpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        const res = await fetch(`${ep.base}/${encodeURIComponent(candidateCode)}.json`, {
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
          const json = await res.json();
          const parsed = parseOpenFoodFactsProduct(json, candidateCode);
          if (parsed.found) {
            parsed.nutritionSource = ep.source;
            if (!parsed.incompleteNutrition) {
              writeCachedBarcode(cleaned, parsed);
              return parsed;
            }
            if (!bestPartialResult) bestPartialResult = parsed;
          }
        }
      } catch {
        // try next endpoint
      }
    }
  }

  // Step 4: Backend secondary lookup (FatSecret / USDA FoodData Central if configured)
  for (const candidateCode of candidatesToTry) {
    try {
      const res = await fetch(`/api/ai/nutrition/barcode/${encodeURIComponent(candidateCode)}`);
      if (res.ok) {
        const json = await res.json();
        if (json?.success && json?.data?.found) {
          writeCachedBarcode(cleaned, json.data);
          return json.data;
        }
      }
    } catch {
      // ignore
    }
  }

  // Step 5: UPCitemdb free trial lookup (keyless, returns product name/brand/image)
  for (const candidateCode of candidatesToTry) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(
        `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(candidateCode)}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (res.ok) {
        const json: any = await res.json();
        const item = json?.items?.[0];
        if (item?.title) {
          const upcResult: BarcodeProductResult = {
            found: true,
            barcode: candidateCode,
            productName: String(item.title),
            brand: item.brand ? String(item.brand) : undefined,
            imageUrl: Array.isArray(item.images) ? item.images[0] : undefined,
            nutritionSource: 'UPCitemdb',
            incompleteNutrition: true,
          };
          if (!bestPartialResult) bestPartialResult = upcResult;
          break;
        }
      }
    } catch {
      // ignore
    }
  }

  if (bestPartialResult) {
    return bestPartialResult;
  }

  return {
    found: false,
    barcode: cleaned,
    errorMessage:
      'Product not found in Open Food Facts, Open Products Facts, or UPCitemdb. Enter the nutrition facts from the package manually.',
  };
}

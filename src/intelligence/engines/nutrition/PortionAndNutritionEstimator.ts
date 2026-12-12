import { TRAINED_FOOD_NUTRITION } from '@/services/foodVisionService';
import { AdaptiveProfileService } from '../../adaptive/AdaptiveProfileService';

export interface PortionNutritionEstimate {
  rawLabel: string;
  resolvedLabel: string;
  foodName: string;
  portionGrams: number;
  portionRangeGrams: [number, number];
  calories: number;
  calorieRange: [number, number];
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  isEstimated: true;
  uncertaintyNote: string;
  usedUserCorrection: boolean;
}

export function estimatePortionAndNutrition(params: {
  predictedLabel: string;
  customGrams?: number;
  portionMultiplier?: number;
  visionConfidence?: number; // 0 - 1
}): PortionNutritionEstimate | null {
  const corrected = AdaptiveProfileService.getFoodCorrection(params.predictedLabel);
  const resolvedKey = (corrected || params.predictedLabel).trim().toLowerCase();
  const profile = TRAINED_FOOD_NUTRITION[resolvedKey];
  if (!profile) return null;

  const multiplier = params.portionMultiplier && params.portionMultiplier > 0 ? params.portionMultiplier : 1;
  const baseGrams = params.customGrams && params.customGrams > 0 ? params.customGrams : profile.defaultGrams * multiplier;
  const scale = baseGrams / 100;

  // Portion uncertainty from a single photo is typically +/- 20% (or +/- 10% if user specified grams)
  const uncertaintyRatio = params.customGrams ? 0.1 : 0.25;
  const minGrams = Math.max(10, Math.round(baseGrams * (1 - uncertaintyRatio)));
  const maxGrams = Math.round(baseGrams * (1 + uncertaintyRatio));

  const calories = Math.round(profile.per100g.calories * scale);
  const minCal = Math.round(profile.per100g.calories * (minGrams / 100));
  const maxCal = Math.round(profile.per100g.calories * (maxGrams / 100));

  return {
    rawLabel: params.predictedLabel,
    resolvedLabel: resolvedKey,
    foodName: profile.foodName,
    portionGrams: Math.round(baseGrams),
    portionRangeGrams: [minGrams, maxGrams],
    calories,
    calorieRange: [minCal, maxCal],
    proteinGrams: Math.round(profile.per100g.proteinGrams * scale * 10) / 10,
    carbsGrams: Math.round(profile.per100g.carbsGrams * scale * 10) / 10,
    fatGrams: Math.round(profile.per100g.fatGrams * scale * 10) / 10,
    isEstimated: true,
    uncertaintyNote: params.customGrams
      ? `Portion set to ${Math.round(baseGrams)}g; recipe/oil variance +/-10%.`
      : `Single-photo portion is estimated (~${minGrams}–${maxGrams}g); adjust grams for exact tracking.`,
    usedUserCorrection: Boolean(corrected),
  };
}

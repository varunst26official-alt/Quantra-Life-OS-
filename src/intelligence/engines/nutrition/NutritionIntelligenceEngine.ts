import { summarizeDailyNutrition } from '@/services/nutritionService';
import type { MealLogItem, WellnessState } from '@/types/lifeos';
import { AdaptiveProfileService } from '../../adaptive/AdaptiveProfileService';
import { RecommendationManager, IntelligenceRecommendation } from '../../core/RecommendationManager';

export interface NutritionIntelligenceReport {
  hasSufficientData: boolean;
  todayCalories: number;
  targetCalories: number;
  calorieAdherencePct: number;
  proteinGrams: number;
  proteinTargetGrams: number;
  waterLiters: number;
  waterTargetLiters: number;
  learnedCorrectionsCount: number;
  recommendations: IntelligenceRecommendation[];
}

export function analyzeNutritionIntelligence(params: {
  mealLogs: MealLogItem[];
  wellness: WellnessState;
  dateISO?: string;
}): NutritionIntelligenceReport {
  const today = params.dateISO || new Date().toISOString().split('T')[0];
  const targetCalories = params.wellness.caloriesTarget || 2200;
  const proteinTarget = Math.round((targetCalories * 0.25) / 4);
  const carbsTarget = Math.round((targetCalories * 0.45) / 4);
  const fatTarget = Math.round((targetCalories * 0.3) / 9);

  const summary = summarizeDailyNutrition({
    mealLogs: params.mealLogs,
    targetCalories,
    proteinTarget,
    carbsTarget,
    fatTarget,
    date: today,
  });

  const todayMeals = params.mealLogs.filter((m) => m.date === today);
  const hasSufficientData = params.mealLogs.length >= 2;
  const calorieAdherencePct =
    summary.targetCalories > 0
      ? Math.round((summary.consumedCalories / summary.targetCalories) * 100)
      : 0;

  if (todayMeals.length > 0 && AdaptiveProfileService.isEnabled()) {
    AdaptiveProfileService.updateNumericBaseline('nutrition_daily_calories', summary.consumedCalories);
    AdaptiveProfileService.updateNumericBaseline('nutrition_daily_protein_g', summary.proteinConsumed);
  }

  const recommendations: IntelligenceRecommendation[] = [];
  if (todayMeals.length > 0 && summary.proteinConsumed < summary.proteinTarget * 0.6) {
    const rec = RecommendationManager.upsert({
      id: 'rec_nut_protein_gap',
      dedupKey: `nut_protein_gap_${today}`,
      domain: 'nutrition',
      title: 'Protein intake is below daily pace',
      reason: `Logged protein is ${summary.proteinConsumed}g vs ${summary.proteinTarget}g target for ${today}.`,
      evidence: [
        `Meals logged today: ${todayMeals.length}`,
        `Protein logged: ${summary.proteinConsumed}g / ${summary.proteinTarget}g`,
      ],
      confidence: 0.84,
      actionLabel: 'Log Meal',
      targetSection: 'wellness',
    });
    if (rec) recommendations.push(rec);
  }

  const waterLiters = params.wellness.waterLitersLogged || 0;
  const waterTargetLiters = params.wellness.waterTargetLiters || 3;
  const learnedCorrectionsCount = Object.keys(AdaptiveProfileService.getProfile().foodCorrections).length;

  return {
    hasSufficientData,
    todayCalories: summary.consumedCalories,
    targetCalories: summary.targetCalories,
    calorieAdherencePct,
    proteinGrams: summary.proteinConsumed,
    proteinTargetGrams: summary.proteinTarget,
    waterLiters,
    waterTargetLiters,
    learnedCorrectionsCount,
    recommendations,
  };
}

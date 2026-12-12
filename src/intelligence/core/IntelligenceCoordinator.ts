import { AppEventBus } from '../events/AppEventBus';
import { AdaptiveProfileService } from '../adaptive/AdaptiveProfileService';
import { RecommendationManager, IntelligenceRecommendation } from '../core/RecommendationManager';
import { analyzeFinanceIntelligence, FinanceIntelligenceReport } from '../engines/finance/FinanceIntelligenceEngine';
import { analyzeFitnessIntelligence, FitnessIntelligenceReport } from '../engines/fitness/FitnessIntelligenceEngine';
import { analyzeNutritionIntelligence, NutritionIntelligenceReport } from '../engines/nutrition/NutritionIntelligenceEngine';
import { analyzeProductivityIntelligence, ProductivityIntelligenceReport } from '../engines/productivity/ProductivityIntelligenceEngine';
import { analyzeLearningIntelligence, LearningIntelligenceReport } from '../engines/learning/LearningIntelligenceEngine';
import { analyzeLifeAdminIntelligence, LifeAdminIntelligenceReport } from '../engines/life/LifeAdminIntelligenceEngine';
import type { useFinanceStore } from '@/stores/financeStore';
import type { useLifeOSStore } from '@/stores/lifeosStore';

type FinanceStoreSnapshot = ReturnType<typeof useFinanceStore.getState>;
type LifeOSStoreSnapshot = ReturnType<typeof useLifeOSStore.getState>;

export interface CrossModuleIntelligenceSummary {
  generatedAt: string;
  adaptiveEnabled: boolean;
  finance: FinanceIntelligenceReport;
  fitness: FitnessIntelligenceReport;
  nutrition: NutritionIntelligenceReport;
  productivity: ProductivityIntelligenceReport;
  learning: LearningIntelligenceReport;
  lifeadmin: LifeAdminIntelligenceReport;
  activeRecommendations: IntelligenceRecommendation[];
}

let busSubscribed = false;

export function initIntelligenceCoordinator(): void {
  if (busSubscribed) return;
  busSubscribed = true;

  AppEventBus.subscribe((event) => {
    if (!AdaptiveProfileService.isEnabled()) return;

    if (event.type === 'FOOD_CORRECTION') {
      AdaptiveProfileService.recordFoodCorrection(
        event.payload.predictedLabel,
        event.payload.correctedLabel
      );
    } else if (event.type === 'MERCHANT_CATEGORY_CORRECTED') {
      AdaptiveProfileService.recordMerchantOverride(
        event.payload.merchant,
        event.payload.correctedCategory
      );
    } else if (event.type === 'WATER_LOGGED') {
      AdaptiveProfileService.updateNumericBaseline(
        'nutrition_daily_water_l',
        event.payload.dailyTotalLiters
      );
    } else if (event.type === 'WORKOUT_COMPLETED') {
      AdaptiveProfileService.updateNumericBaseline(
        'fitness_completion_rate',
        event.payload.completionRate
      );
    }
  });
}

export function runCrossModuleIntelligence(
  finance: Pick<
    FinanceStoreSnapshot,
    'assets' | 'transactions' | 'expenses' | 'incomes' | 'debts' | 'policies' | 'goals' | 'bills' | 'currency' | 'emergencyTargetMonths'
  >,
  lifeos: Pick<
    LifeOSStoreSnapshot,
    'workoutSessions' | 'wellness' | 'userInputs' | 'mealLogs' | 'tasks' | 'focusSessions' | 'learningItems' | 'learningBooks' | 'adminChecklists' | 'documents'
  >
): CrossModuleIntelligenceSummary {
  initIntelligenceCoordinator();

  const financeReport = analyzeFinanceIntelligence({
    assets: finance.assets,
    transactions: finance.transactions,
    expenses: finance.expenses,
    incomes: finance.incomes,
    debts: finance.debts,
    policies: finance.policies,
    goals: finance.goals,
    bills: finance.bills,
    currency: finance.currency,
    emergencyTargetMonths: finance.emergencyTargetMonths,
  });

  const fitnessReport = analyzeFitnessIntelligence({
    workoutSessions: lifeos.workoutSessions,
    wellness: lifeos.wellness,
    lastWorkoutFeedback: lifeos.userInputs?.lastWorkoutFeedback,
  });

  const nutritionReport = analyzeNutritionIntelligence({
    mealLogs: lifeos.mealLogs,
    wellness: lifeos.wellness,
  });

  const productivityReport = analyzeProductivityIntelligence({
    tasks: lifeos.tasks,
    focusSessions: lifeos.focusSessions,
  });

  const learningReport = analyzeLearningIntelligence({
    learningItems: lifeos.learningItems,
    learningBooks: lifeos.learningBooks,
  });

  const lifeadminReport = analyzeLifeAdminIntelligence({
    adminChecklists: lifeos.adminChecklists,
    documents: lifeos.documents,
    bills: finance.bills,
  });

  return {
    generatedAt: new Date().toISOString(),
    adaptiveEnabled: AdaptiveProfileService.isEnabled(),
    finance: financeReport,
    fitness: fitnessReport,
    nutrition: nutritionReport,
    productivity: productivityReport,
    learning: learningReport,
    lifeadmin: lifeadminReport,
    activeRecommendations: RecommendationManager.getActive(),
  };
}

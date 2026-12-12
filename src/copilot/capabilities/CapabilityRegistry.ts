import { z } from 'zod';
import { useFinanceStore } from '@/stores/financeStore';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { useMasteryStore } from '@/stores/masteryStore';
import {
  computeMonthlyFinanceMetrics,
  computeExplainableHealthScore,
} from '@/services/financeCalculations';
import { summarizeDailyNutrition } from '@/services/nutritionService';
import { CURRENCY_CONFIGS } from '@/utils/formatters';
import { AppEventBus } from '@/intelligence/events/AppEventBus';
import { runCrossModuleIntelligence } from '@/intelligence/core/IntelligenceCoordinator';
import { analyzeFinanceIntelligence } from '@/intelligence/engines/finance/FinanceIntelligenceEngine';
import { analyzeFitnessIntelligence } from '@/intelligence/engines/fitness/FitnessIntelligenceEngine';
import { analyzeLifeAdminIntelligence } from '@/intelligence/engines/life/LifeAdminIntelligenceEngine';
import { RecommendationManager } from '@/intelligence/core/RecommendationManager';
import type { ExpenseCategory } from '@/types/finance';

export type CapabilityPermission = 'read' | 'write' | 'destructive';

export interface CapabilityContext {
  conversationId: string;
  actionId: string;
  idempotencyKey?: string;
}

export interface CopilotCapability<Input = any, Output = any> {
  id: string;
  module: 'finance' | 'fitness' | 'nutrition' | 'productivity' | 'learning' | 'lifeadmin' | 'overview' | 'intelligence';
  description: string;
  permission: CapabilityPermission;
  requiresConfirmation: boolean;
  schema: z.ZodType<Input>;
  execute: (input: Input, context: CapabilityContext) => Promise<Output>;
}

const EXPENSE_CATEGORIES = [
  'HOUSING_RENT',
  'EMI_LOANS',
  'FOOD_DINING',
  'UTILITIES_BILLS',
  'SHOPPING_LIFESTYLE',
  'TRAVEL_COMMUTE',
  'HEALTHCARE_INSURANCE',
  'ENTERTAINMENT_SUBS',
  'EDUCATION',
  'OTHER_EXPENSE',
] as const;

const capabilities = new Map<string, CopilotCapability>();

function register<I, O>(cap: CopilotCapability<I, O>): void {
  capabilities.set(cap.id, cap);
}

// ============================================================================
// FINANCE CAPABILITIES (Deterministic calculations + ledger source of truth)
// ============================================================================

register({
  id: 'finance.get_summary',
  module: 'finance',
  description: 'Retrieve monthly income, expenses, savings rate, net worth, and 5-pillar health score.',
  permission: 'read',
  requiresConfirmation: false,
  schema: z.object({}).passthrough(),
  execute: async () => {
    const fin = useFinanceStore.getState();
    const summary = fin.getPortfolioSummary();
    const metrics = computeMonthlyFinanceMetrics({
      assets: fin.assets,
      debts: fin.debts,
      expenses: fin.expenses,
      incomes: fin.incomes,
      transactions: fin.transactions,
    });
    const health = computeExplainableHealthScore({
      metrics,
      assets: fin.assets,
      policies: fin.policies,
    });
    return {
      currency: fin.currency,
      totalNetWorthUSD: summary.totalNetWorth,
      grossAssetsUSD: summary.grossAssets,
      monthlyIncomeUSD: metrics.monthlyIncome,
      monthlyExpenseUSD: metrics.monthlyExpenses,
      savingsRatePct: metrics.savingsRatePercent,
      healthScore: health.totalScore,
      liquidRunwayMonths: summary.liquidRunwayMonths,
    };
  },
});

register({
  id: 'finance.list_expenses',
  module: 'finance',
  description: 'List recent expenses optionally filtered by category.',
  permission: 'read',
  requiresConfirmation: false,
  schema: z.object({
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  execute: async (input) => {
    const fin = useFinanceStore.getState();
    const filtered = input.category
      ? fin.expenses.filter((e) => e.category === input.category)
      : fin.expenses;
    const limit = input.limit ?? 5;
    return {
      currency: fin.currency,
      totalCount: filtered.length,
      items: filtered.slice(0, limit).map((e) => ({
        id: e.id,
        title: e.title,
        category: e.category,
        amountUSD: e.amount,
        date: e.date,
      })),
    };
  },
});

register({
  id: 'finance.add_expense',
  module: 'finance',
  description: 'Record a verified expense into the finance ledger.',
  permission: 'write',
  requiresConfirmation: true,
  schema: z.object({
    title: z.string().min(1).max(120),
    amountLocal: z.number().positive().max(100_000_000),
    category: z.enum(EXPENSE_CATEGORIES).default('OTHER_EXPENSE'),
    date: z.string().optional(),
  }),
  execute: async (input) => {
    const fin = useFinanceStore.getState();
    const rate = CURRENCY_CONFIGS[fin.currency]?.rateFromUSD || 84.5;
    const amountUSD = fin.currency === 'USD' ? input.amountLocal : input.amountLocal / rate;
    const date = input.date || new Date().toISOString().split('T')[0];

    fin.addExpense({
      title: input.title,
      category: input.category as ExpenseCategory,
      amount: amountUSD,
      paymentMethod: 'UPI',
      frequency: 'ONE_TIME',
      date,
      notes: 'Recorded via Quantrix Copilot',
    });

    return {
      recorded: true,
      title: input.title,
      amountLocal: input.amountLocal,
      currency: fin.currency,
      category: input.category,
      date,
    };
  },
});

register({
  id: 'finance.add_income',
  module: 'finance',
  description: 'Record an income entry into the finance ledger.',
  permission: 'write',
  requiresConfirmation: true,
  schema: z.object({
    source: z.string().min(1).max(120),
    amountLocal: z.number().positive().max(100_000_000),
    date: z.string().optional(),
  }),
  execute: async (input) => {
    const fin = useFinanceStore.getState();
    const rate = CURRENCY_CONFIGS[fin.currency]?.rateFromUSD || 84.5;
    const amountUSD = fin.currency === 'USD' ? input.amountLocal : input.amountLocal / rate;
    const date = input.date || new Date().toISOString().split('T')[0];

    fin.addIncome({
      source: input.source,
      category: 'SALARY',
      amount: amountUSD,
      frequency: 'ONE_TIME',
      date,
      notes: 'Recorded via Quantrix Copilot',
    });

    return {
      recorded: true,
      source: input.source,
      amountLocal: input.amountLocal,
      currency: fin.currency,
      date,
    };
  },
});

register({
  id: 'finance.get_intelligence',
  module: 'finance',
  description: 'Analyze recurring expenses, unusual spending flags, and financial recommendations.',
  permission: 'read',
  requiresConfirmation: false,
  schema: z.object({}).passthrough(),
  execute: async () => {
    const fin = useFinanceStore.getState();
    return analyzeFinanceIntelligence({
      assets: fin.assets,
      transactions: fin.transactions,
      expenses: fin.expenses,
      incomes: fin.incomes,
      debts: fin.debts,
      policies: fin.policies,
      goals: fin.goals,
      bills: fin.bills,
      currency: fin.currency,
      emergencyTargetMonths: fin.emergencyTargetMonths,
    });
  },
});

// ============================================================================
// FITNESS CAPABILITIES
// ============================================================================

register({
  id: 'fitness.get_workout_plan',
  module: 'fitness',
  description: 'Retrieve the active adaptive workout plan and recent session stats.',
  permission: 'read',
  requiresConfirmation: false,
  schema: z.object({}).passthrough(),
  execute: async () => {
    const lifeos = useLifeOSStore.getState();
    const report = analyzeFitnessIntelligence({
      workoutSessions: lifeos.workoutSessions,
      wellness: lifeos.wellness,
      lastWorkoutFeedback: lifeos.userInputs?.lastWorkoutFeedback,
    });
    return {
      hasBlueprint: Boolean(lifeos.activeBlueprint),
      workoutDays: lifeos.activeBlueprint?.routines?.slice(0, 7).map((d) => ({
        dayName: d.dayName,
        focusTitle: d.focusTitle,
        durationMin: d.durationMin,
        isRestDay: Boolean(d.isRestDay),
      })) ?? [],
      intelligence: report,
    };
  },
});

register({
  id: 'fitness.log_workout',
  module: 'fitness',
  description: 'Log a completed workout session into LifeOS.',
  permission: 'write',
  requiresConfirmation: true,
  schema: z.object({
    workoutTitle: z.string().min(1).max(100).default('Workout Session'),
    workoutMinutes: z.number().int().min(1).max(360),
  }),
  execute: async (input, ctx) => {
    const lifeos = useLifeOSStore.getState();
    lifeos.logWorkoutMinutes(input.workoutMinutes);
    lifeos.recordWorkoutSession({
      splitName: input.workoutTitle,
      durationMinutes: input.workoutMinutes,
      notes: 'Logged via Quantrix Copilot',
      sets: [
        {
          exerciseId: 'ex_copilot',
          exerciseName: input.workoutTitle,
          muscleGroup: 'Full Body',
          setNumber: 1,
          weightKg: 20,
          reps: 10,
        },
      ],
    });
    useMasteryStore.getState().awardPoints('WELLNESS', 30, 'Workout logged via Copilot');

    AppEventBus.publish({
      type: 'WORKOUT_COMPLETED',
      eventId: `evt_${ctx.actionId}`,
      schemaVersion: 1,
      occurredAt: new Date().toISOString(),
      idempotencyKey: ctx.idempotencyKey,
      payload: {
        workoutId: ctx.actionId,
        splitName: input.workoutTitle,
        durationMinutes: input.workoutMinutes,
        completionRate: 100,
      },
    });

    return {
      logged: true,
      workoutTitle: input.workoutTitle,
      workoutMinutes: input.workoutMinutes,
    };
  },
});

// ============================================================================
// NUTRITION CAPABILITIES
// ============================================================================

register({
  id: 'nutrition.get_summary',
  module: 'nutrition',
  description: 'Retrieve today’s calorie, protein, carb, fat, and water intake.',
  permission: 'read',
  requiresConfirmation: false,
  schema: z.object({}).passthrough(),
  execute: async () => {
    const lifeos = useLifeOSStore.getState();
    const today = new Date().toISOString().split('T')[0];
    const todayMeals = lifeos.mealLogs.filter((m) => m.date === today);
    const targetCalories = lifeos.wellness?.caloriesTarget || 2200;
    const proteinTarget = Math.round((targetCalories * 0.25) / 4);
    const carbsTarget = Math.round((targetCalories * 0.45) / 4);
    const fatTarget = Math.round((targetCalories * 0.3) / 9);
    const summary = summarizeDailyNutrition({
      mealLogs: lifeos.mealLogs,
      targetCalories,
      proteinTarget,
      carbsTarget,
      fatTarget,
      date: today,
    });
    return {
      ...summary,
      waterLiters: lifeos.wellness?.waterLitersLogged || 0,
      waterTargetLiters: lifeos.wellness?.waterTargetLiters || 3.0,
      mealsCount: todayMeals.length,
    };
  },
});

register({
  id: 'nutrition.log_water',
  module: 'nutrition',
  description: 'Log water hydration intake in liters.',
  permission: 'write',
  requiresConfirmation: true,
  schema: z.object({
    waterLiters: z.number().positive().max(10),
  }),
  execute: async (input, ctx) => {
    const lifeos = useLifeOSStore.getState();
    lifeos.logWater(input.waterLiters);
    useMasteryStore.getState().awardPoints('WELLNESS', 15, 'Hydration logged via Copilot');
    const updated = useLifeOSStore.getState().wellness?.waterLitersLogged || input.waterLiters;

    AppEventBus.publish({
      type: 'WATER_LOGGED',
      eventId: `evt_${ctx.actionId}`,
      schemaVersion: 1,
      occurredAt: new Date().toISOString(),
      idempotencyKey: ctx.idempotencyKey,
      payload: {
        liters: input.waterLiters,
        dailyTotalLiters: updated,
      },
    });

    return {
      logged: true,
      addedLiters: input.waterLiters,
      dailyTotalLiters: updated,
      targetLiters: lifeos.wellness?.waterTargetLiters || 3.0,
    };
  },
});

register({
  id: 'nutrition.log_meal',
  module: 'nutrition',
  description: 'Log a meal with calories and macros.',
  permission: 'write',
  requiresConfirmation: true,
  schema: z.object({
    mealName: z.string().min(1).max(100),
    calories: z.number().int().positive().max(5000),
    proteinGrams: z.number().min(0).max(500).optional(),
    mealType: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']).default('LUNCH'),
  }),
  execute: async (input, ctx) => {
    const lifeos = useLifeOSStore.getState();
    const protein = input.proteinGrams ?? Math.round(input.calories * 0.06);
    lifeos.addMealLog({
      mealType: input.mealType,
      name: input.mealName,
      calories: input.calories,
      proteinGrams: protein,
      carbsGrams: Math.round(input.calories * 0.1),
      fatGrams: Math.round(input.calories * 0.03),
      portionDescription: 'Logged via Quantrix Copilot',
    });
    useMasteryStore.getState().awardPoints('WELLNESS', 15, 'Meal logged via Copilot');

    AppEventBus.publish({
      type: 'MEAL_LOGGED',
      eventId: `evt_${ctx.actionId}`,
      schemaVersion: 1,
      occurredAt: new Date().toISOString(),
      idempotencyKey: ctx.idempotencyKey,
      payload: {
        mealId: ctx.actionId,
        name: input.mealName,
        calories: input.calories,
        proteinGrams: protein,
        isEstimated: true,
      },
    });

    return {
      logged: true,
      mealName: input.mealName,
      calories: input.calories,
      proteinGrams: protein,
    };
  },
});

// ============================================================================
// PRODUCTIVITY CAPABILITIES
// ============================================================================

register({
  id: 'productivity.list_tasks',
  module: 'productivity',
  description: 'List pending or completed tasks from the LifeOS agenda.',
  permission: 'read',
  requiresConfirmation: false,
  schema: z.object({
    status: z.enum(['PENDING', 'COMPLETED', 'ALL']).default('PENDING'),
  }),
  execute: async (input) => {
    const lifeos = useLifeOSStore.getState();
    const tasks =
      input.status === 'PENDING'
        ? lifeos.tasks.filter((t) => t.status !== 'COMPLETED')
        : input.status === 'COMPLETED'
          ? lifeos.tasks.filter((t) => t.status === 'COMPLETED')
          : lifeos.tasks;
    return {
      totalCount: tasks.length,
      tasks: tasks.slice(0, 10).map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        category: t.category,
        status: t.status,
        time: t.time,
      })),
    };
  },
});

register({
  id: 'productivity.create_task',
  module: 'productivity',
  description: 'Create a new task in the LifeOS agenda.',
  permission: 'write',
  requiresConfirmation: true,
  schema: z.object({
    taskTitle: z.string().min(1).max(160),
    taskPriority: z.enum(['HIGH', 'MEDIUM', 'LOW']).default('MEDIUM'),
    taskCategory: z
      .enum(['FINANCE', 'WELLNESS', 'PRODUCTIVITY', 'LEARNING', 'LIFEADMIN'])
      .default('PRODUCTIVITY'),
    taskTime: z.string().default('Today'),
  }),
  execute: async (input) => {
    const lifeos = useLifeOSStore.getState();
    lifeos.addTask({
      title: input.taskTitle,
      category: input.taskCategory,
      priority: input.taskPriority,
      status: 'TODO',
      badgeLabel: 'Quantrix Copilot',
      time: input.taskTime,
    });
    useMasteryStore.getState().awardPoints('PRODUCTIVITY', 20, 'Task created via Copilot');
    return {
      created: true,
      title: input.taskTitle,
      priority: input.taskPriority,
      category: input.taskCategory,
      time: input.taskTime,
    };
  },
});

register({
  id: 'productivity.complete_task',
  module: 'productivity',
  description: 'Mark a pending task as completed.',
  permission: 'write',
  requiresConfirmation: true,
  schema: z.object({
    taskId: z.string().min(1),
    taskTitle: z.string().optional(),
  }),
  execute: async (input, ctx) => {
    const lifeos = useLifeOSStore.getState();
    const target = lifeos.tasks.find((t) => t.id === input.taskId);
    if (!target) {
      throw new Error(`Task ${input.taskId} not found`);
    }
    lifeos.toggleTaskComplete(target.id);
    useMasteryStore.getState().awardPoints('PRODUCTIVITY', 25, 'Task completed via Copilot');

    AppEventBus.publish({
      type: 'TASK_COMPLETED',
      eventId: `evt_${ctx.actionId}`,
      schemaVersion: 1,
      occurredAt: new Date().toISOString(),
      idempotencyKey: ctx.idempotencyKey,
      payload: {
        taskId: target.id,
        title: target.title,
        category: target.category,
        priority: target.priority,
      },
    });

    return {
      completed: true,
      taskId: target.id,
      title: target.title,
    };
  },
});

// ============================================================================
// LEARNING & LIFE ADMIN & OVERVIEW CAPABILITIES
// ============================================================================

register({
  id: 'learning.get_progress',
  module: 'learning',
  description: 'Retrieve active courses, books, and learning progress.',
  permission: 'read',
  requiresConfirmation: false,
  schema: z.object({}).passthrough(),
  execute: async () => {
    const lifeos = useLifeOSStore.getState();
    return {
      itemsCount: lifeos.learningItems.length,
      booksCount: lifeos.learningBooks.length,
      items: lifeos.learningItems.slice(0, 8).map((i) => ({
        id: i.id,
        title: i.title,
        progressPercent: i.progressPercent,
        status: i.status,
      })),
    };
  },
});

register({
  id: 'lifeadmin.get_obligations',
  module: 'lifeadmin',
  description: 'Retrieve upcoming bills, expiring documents, and pending checklists.',
  permission: 'read',
  requiresConfirmation: false,
  schema: z.object({}).passthrough(),
  execute: async () => {
    const fin = useFinanceStore.getState();
    const lifeos = useLifeOSStore.getState();
    return analyzeLifeAdminIntelligence({
      adminChecklists: lifeos.adminChecklists,
      documents: lifeos.documents,
      bills: fin.bills,
    });
  },
});

register({
  id: 'lifeadmin.toggle_checklist',
  module: 'lifeadmin',
  description: 'Toggle a Life Admin checklist item.',
  permission: 'write',
  requiresConfirmation: true,
  schema: z.object({
    checklistId: z.string().min(1),
  }),
  execute: async (input) => {
    const lifeos = useLifeOSStore.getState();
    const item = lifeos.adminChecklists.find((c) => c.id === input.checklistId);
    if (!item) {
      throw new Error(`Checklist item ${input.checklistId} not found`);
    }
    lifeos.toggleChecklist(item.id);
    return {
      toggled: true,
      id: item.id,
      title: item.title,
      nowCompleted: !item.isCompleted,
    };
  },
});

register({
  id: 'overview.get_briefing',
  module: 'overview',
  description: 'Get a cross-module adaptive intelligence briefing across all Quantra domains.',
  permission: 'read',
  requiresConfirmation: false,
  schema: z.object({}).passthrough(),
  execute: async () => {
    const fin = useFinanceStore.getState();
    const lifeos = useLifeOSStore.getState();
    return runCrossModuleIntelligence(fin, lifeos);
  },
});

register({
  id: 'intelligence.respond_recommendation',
  module: 'intelligence',
  description: 'Accept, reject, or dismiss an adaptive intelligence recommendation.',
  permission: 'write',
  requiresConfirmation: false,
  schema: z.object({
    recommendationId: z.string().min(1),
    decision: z.enum(['accepted', 'rejected', 'dismissed']),
    note: z.string().optional(),
  }),
  execute: async (input) => {
    const updated = RecommendationManager.respond(
      input.recommendationId,
      input.decision,
      input.note
    );
    if (!updated) {
      throw new Error(`Recommendation ${input.recommendationId} not found`);
    }
    return {
      recommendationId: updated.id,
      status: updated.status,
    };
  },
});

export function getCapability(id: string): CopilotCapability | undefined {
  return capabilities.get(id);
}

export function listCapabilities(): CopilotCapability[] {
  return Array.from(capabilities.values());
}

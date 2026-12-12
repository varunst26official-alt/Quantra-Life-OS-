import type {
  AdminChecklistItem,
  DocumentItem,
  FocusSessionItem,
  LearningBookItem,
  LearningItem,
  LifeOSSection,
  MealLogItem,
  TaskItem,
  WellnessState,
  WorkoutSession,
} from '@/types/lifeos';
import type {
  Asset,
  Currency,
  DebtItem,
  ExpenseItem,
  GoalItem,
  IncomeItem,
  Transaction,
} from '@/types/finance';
import { computeMonthlyFinanceMetrics } from './financeCalculations';
import { formatCurrency } from '../utils/formatters';

export type OverviewTimeframe = 'week' | 'month' | 'year';

export type SectionStatus = 'on_track' | 'attention' | 'completed' | 'no_data';

export interface DashboardSectionProgress {
  sectionId: LifeOSSection;
  sectionName: string;
  primaryLabel: string;
  secondaryInfo: string;
  currentValue: number | null;
  targetValue: number | null;
  progressPercentage: number | null;
  unit: string;
  status: SectionStatus;
  lastUpdated: string | null;
  targetSubTab?: string;
}

export interface DashboardActivity {
  id: string;
  title: string;
  module: string;
  sectionId: LifeOSSection;
  date: string;
  detail: string;
}

export interface DashboardInsight {
  id: string;
  title: string;
  reason: string;
  actionLabel: string;
  sectionId: LifeOSSection;
}

export interface OverviewDashboardData {
  timeframe: OverviewTimeframe;
  sections: DashboardSectionProgress[];
  completedGoals: number;
  totalGoals: number;
  completedTasks: number;
  totalTasks: number;
  pendingTasks: number;
  recentActivities: DashboardActivity[];
  insights: DashboardInsight[];
}

function getTimeframeCutoffISO(timeframe: OverviewTimeframe, now = new Date()): string {
  const days = timeframe === 'week' ? 7 : timeframe === 'month' ? 30 : 365;
  const cutoff = new Date(now.getTime() - days * 86400000);
  return cutoff.toISOString().split('T')[0];
}

function clampPct(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function buildOverviewDashboardData(params: {
  timeframe: OverviewTimeframe;
  currency: Currency;
  assets: Asset[];
  debts: DebtItem[];
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  transactions: Transaction[];
  goals: GoalItem[];
  tasks: TaskItem[];
  wellness: WellnessState;
  workoutSessions: WorkoutSession[];
  recommendedSessionsPerWeek: number;
  mealLogs: MealLogItem[];
  learningItems: LearningItem[];
  learningBooks: LearningBookItem[];
  documents: DocumentItem[];
  adminChecklists: AdminChecklistItem[];
  focusSessions: FocusSessionItem[];
  dismissedInsightIds?: string[];
  now?: Date;
}): OverviewDashboardData {
  const now = params.now || new Date();
  const cutoff = getTimeframeCutoffISO(params.timeframe, now);
  const todayStr = now.toISOString().split('T')[0];

  // ── 1. Finance (Savings Goal Progress + Monthly Income vs Expenses) ──────
  const metrics = computeMonthlyFinanceMetrics({
    assets: params.assets,
    debts: params.debts,
    incomes: params.incomes,
    expenses: params.expenses,
    transactions: params.transactions,
  });

  const hasFinanceData =
    params.goals.length > 0 || metrics.monthlyIncome > 0 || metrics.monthlyExpenses > 0;

  let financeProgress: number | null = null;
  let financeCurrent: number | null = null;
  let financeTarget: number | null = null;
  let financeStatus: SectionStatus = 'no_data';

  if (params.goals.length > 0) {
    const saved = params.goals.reduce((s, g) => s + Math.max(0, Number(g.currentSaved) || 0), 0);
    const target = params.goals.reduce((s, g) => s + Math.max(0, Number(g.targetAmount) || 0), 0);
    if (target > 0) {
      financeCurrent = Math.round(saved);
      financeTarget = Math.round(target);
      financeProgress = clampPct((saved / target) * 100);
      financeStatus = financeProgress >= 100 ? 'completed' : financeProgress >= 40 ? 'on_track' : 'attention';
    }
  } else if (metrics.monthlyIncome > 0) {
    financeCurrent = Math.round(metrics.savingsRatePercent);
    financeTarget = 25;
    financeProgress = clampPct((Math.max(0, metrics.savingsRatePercent) / 25) * 100);
    financeStatus = metrics.savingsRatePercent >= 20 ? 'on_track' : 'attention';
  }

  const financeSection: DashboardSectionProgress = {
    sectionId: 'finance',
    sectionName: 'Finance',
    primaryLabel: params.goals.length > 0 ? 'Savings goal progress' : 'Monthly savings rate',
    secondaryInfo: hasFinanceData
      ? `Income ${formatCurrency(metrics.monthlyIncome, params.currency)} vs Spend ${formatCurrency(metrics.monthlyExpenses, params.currency)}`
      : 'Add income, expenses, or a savings goal to track progress',
    currentValue: financeCurrent,
    targetValue: financeTarget,
    progressPercentage: financeProgress,
    unit: params.goals.length > 0 ? params.currency : '%',
    status: financeStatus,
    lastUpdated: params.transactions[0]?.date ?? null,
  };

  // ── 2. Fitness & Wellness (Completed Workouts only, never generated plans) ─
  const completedWorkoutsInRange = params.workoutSessions.filter((w) => w.date >= cutoff);
  const multiplier = params.timeframe === 'week' ? 1 : params.timeframe === 'month' ? 4 : 52;
  const targetSessions = Math.max(1, (params.recommendedSessionsPerWeek || 4) * multiplier);
  const hasFitnessData = params.workoutSessions.length > 0 || params.wellness.workoutMinutesLogged > 0;
  const fitnessPct = hasFitnessData
    ? clampPct((completedWorkoutsInRange.length / targetSessions) * 100)
    : null;

  const fitnessSection: DashboardSectionProgress = {
    sectionId: 'wellness',
    sectionName: 'Fitness & Wellness',
    primaryLabel: 'Workout consistency',
    secondaryInfo: hasFitnessData
      ? `${completedWorkoutsInRange.length} / ${targetSessions} sessions · ${params.wellness.workoutMinutesLogged}m logged`
      : 'Complete a workout session to start tracking consistency',
    currentValue: hasFitnessData ? completedWorkoutsInRange.length : null,
    targetValue: hasFitnessData ? targetSessions : null,
    progressPercentage: fitnessPct,
    unit: 'sessions',
    status:
      fitnessPct === null
        ? 'no_data'
        : fitnessPct >= 100
        ? 'completed'
        : fitnessPct >= 50
        ? 'on_track'
        : 'attention',
    lastUpdated: params.workoutSessions[0]?.date ?? null,
  };

  // ── 3. Nutrition (Confirmed Food Logs) ───────────────────────────────────
  const confirmedMeals = params.mealLogs.filter(
    (m) => m.date >= cutoff && m.verificationStatus !== 'ESTIMATED'
  );
  const effectiveMeals =
    confirmedMeals.length > 0
      ? confirmedMeals
      : params.mealLogs.filter((m) => m.date >= cutoff);
  const todayMeals = effectiveMeals.filter((m) => m.date === todayStr);
  const todayCalories = todayMeals.reduce((s, m) => s + (Number(m.calories) || 0), 0);
  const todayProtein = Math.round(
    todayMeals.reduce((s, m) => s + (Number(m.proteinGrams) || 0), 0)
  );
  const hasNutritionData = effectiveMeals.length > 0;
  const calTarget = params.wellness.caloriesTarget > 0 ? params.wellness.caloriesTarget : null;
  const nutritionPct =
    hasNutritionData && calTarget
      ? clampPct((todayCalories / calTarget) * 100)
      : null;

  const nutritionSection: DashboardSectionProgress = {
    sectionId: 'wellness',
    sectionName: 'Nutrition',
    primaryLabel: 'Daily calorie target consistency',
    secondaryInfo: hasNutritionData
      ? `${Math.round(todayCalories)} / ${calTarget ?? '--'} kcal today · ${todayProtein}g protein`
      : 'Log or scan a confirmed meal to track calories and macros',
    currentValue: hasNutritionData ? Math.round(todayCalories) : null,
    targetValue: hasNutritionData ? calTarget : null,
    progressPercentage: nutritionPct,
    unit: 'kcal',
    status:
      nutritionPct === null
        ? 'no_data'
        : nutritionPct >= 85 && nutritionPct <= 115
        ? 'completed'
        : nutritionPct >= 50
        ? 'on_track'
        : 'attention',
    lastUpdated: effectiveMeals[effectiveMeals.length - 1]?.date ?? null,
    targetSubTab: 'NUTRITION',
  };

  // ── 4. Productivity (Tasks Completed vs Pending) ─────────────────────────
  const completedTasks = params.tasks.filter((t) => t.status === 'COMPLETED').length;
  const pendingTasks = params.tasks.filter(
    (t) => t.status === 'TODO' || t.status === 'IN_PROGRESS'
  ).length;
  const totalTasks = params.tasks.length;
  const prodPct = totalTasks > 0 ? clampPct((completedTasks / totalTasks) * 100) : null;

  const productivitySection: DashboardSectionProgress = {
    sectionId: 'productivity',
    sectionName: 'Productivity',
    primaryLabel: 'Task completion',
    secondaryInfo:
      totalTasks > 0
        ? `${completedTasks} completed · ${pendingTasks} pending`
        : 'Add tasks in Productivity to track completion',
    currentValue: totalTasks > 0 ? completedTasks : null,
    targetValue: totalTasks > 0 ? totalTasks : null,
    progressPercentage: prodPct,
    unit: 'tasks',
    status:
      prodPct === null
        ? 'no_data'
        : prodPct >= 100
        ? 'completed'
        : prodPct >= 50
        ? 'on_track'
        : 'attention',
    lastUpdated: params.focusSessions[0]?.date ?? null,
  };

  // ── 5. Learning & Career (Hours Completed vs Target) ─────────────────────
  const totalLearningHours = params.learningItems.reduce(
    (s, l) => s + (Number(l.hoursSpent) || 0),
    0
  );
  const targetLearningHours = params.learningItems.reduce(
    (s, l) => s + (Number(l.targetHours) || 0),
    0
  );
  const hasLearningData = params.learningItems.length > 0 || params.learningBooks.length > 0;
  let learningPct: number | null = null;
  if (targetLearningHours > 0) {
    learningPct = clampPct((totalLearningHours / targetLearningHours) * 100);
  } else if (params.learningItems.length > 0) {
    const avg =
      params.learningItems.reduce((s, l) => s + (Number(l.progressPercent) || 0), 0) /
      params.learningItems.length;
    learningPct = clampPct(avg);
  }

  const learningSection: DashboardSectionProgress = {
    sectionId: 'learning',
    sectionName: 'Learning & Career',
    primaryLabel: 'Learning goal progress',
    secondaryInfo: hasLearningData
      ? `${Math.round(totalLearningHours * 10) / 10}h / ${targetLearningHours || '--'}h · ${params.learningBooks.length} book(s)`
      : 'Add a learning track or book to measure progress',
    currentValue: hasLearningData ? Math.round(totalLearningHours * 10) / 10 : null,
    targetValue: targetLearningHours > 0 ? targetLearningHours : null,
    progressPercentage: learningPct,
    unit: 'hrs',
    status:
      learningPct === null
        ? 'no_data'
        : learningPct >= 100
        ? 'completed'
        : learningPct >= 40
        ? 'on_track'
        : 'attention',
    lastUpdated: null,
  };

  // ── 6. Life Administration (Responsibilities & Expiring Docs) ────────────
  const completedAdmin = params.adminChecklists.filter((c) => c.isCompleted).length;
  const totalAdmin = params.adminChecklists.length;
  const expiringDocs = params.documents.filter(
    (d) => d.status === 'EXPIRING_SOON' || d.status === 'EXPIRED'
  ).length;
  const hasAdminData = totalAdmin > 0 || params.documents.length > 0;
  const adminPct =
    totalAdmin > 0
      ? clampPct((completedAdmin / totalAdmin) * 100)
      : params.documents.length > 0
      ? clampPct(((params.documents.length - expiringDocs) / params.documents.length) * 100)
      : null;

  const lifeAdminSection: DashboardSectionProgress = {
    sectionId: 'lifeadmin',
    sectionName: 'Life Administration',
    primaryLabel: 'Responsibilities completed',
    secondaryInfo: hasAdminData
      ? `${completedAdmin}/${totalAdmin} checklists · ${expiringDocs} expiring reminder(s)`
      : 'Add essential documents or checklists to track renewals',
    currentValue: totalAdmin > 0 ? completedAdmin : params.documents.length > 0 ? params.documents.length - expiringDocs : null,
    targetValue: totalAdmin > 0 ? totalAdmin : params.documents.length > 0 ? params.documents.length : null,
    progressPercentage: adminPct,
    unit: 'items',
    status:
      adminPct === null
        ? 'no_data'
        : expiringDocs > 0
        ? 'attention'
        : adminPct >= 100
        ? 'completed'
        : 'on_track',
    lastUpdated: null,
  };

  // ── Recent Activity Feed (Latest 5 Real Events, Zero Duplicates) ─────────
  const rawActivities: DashboardActivity[] = [];

  for (const w of params.workoutSessions.slice(0, 5)) {
    rawActivities.push({
      id: `act_workout_${w.id}`,
      title: `Workout completed: ${w.splitName}`,
      module: 'Fitness & Wellness',
      sectionId: 'wellness',
      date: w.date,
      detail: `${w.durationMinutes} min · ${w.totalSets} sets`,
    });
  }
  for (const m of params.mealLogs.slice(-5).reverse()) {
    rawActivities.push({
      id: `act_meal_${m.id}`,
      title: `Meal logged: ${m.name}`,
      module: 'Nutrition',
      sectionId: 'wellness',
      date: m.date,
      detail: `${m.calories} kcal · ${m.mealType}`,
    });
  }
  for (const tx of params.transactions.slice(0, 5)) {
    rawActivities.push({
      id: `act_tx_${tx.id}`,
      title: `${tx.type}: ${tx.assetSymbol || tx.assetName}`,
      module: 'Finance',
      sectionId: 'finance',
      date: tx.date,
      detail: formatCurrency(tx.totalAmount, params.currency),
    });
  }
  for (const t of params.tasks.filter((x) => x.status === 'COMPLETED').slice(0, 5)) {
    rawActivities.push({
      id: `act_task_${t.id}`,
      title: `Task completed: ${t.title}`,
      module: 'Productivity',
      sectionId: 'productivity',
      date: todayStr,
      detail: t.category,
    });
  }
  for (const f of params.focusSessions.slice(0, 3)) {
    rawActivities.push({
      id: `act_focus_${f.id}`,
      title: `Focus session: ${f.taskTitle || f.sessionType}`,
      module: 'Productivity',
      sectionId: 'productivity',
      date: f.date,
      detail: `${f.durationMinutes} min`,
    });
  }

  const recentActivities = rawActivities
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  // ── Data-Driven Insights (Max 2, Traceable, Dismissible) ─────────────────
  const candidateInsights: DashboardInsight[] = [];

  if (completedWorkoutsInRange.length >= (params.recommendedSessionsPerWeek || 4)) {
    candidateInsights.push({
      id: 'insight_workouts_complete',
      title: 'Weekly workout target reached',
      reason: `You have logged ${completedWorkoutsInRange.length} completed sessions this ${params.timeframe}.`,
      actionLabel: 'Review Fitness',
      sectionId: 'wellness',
    });
  } else if (hasFitnessData && completedWorkoutsInRange.length === 0) {
    candidateInsights.push({
      id: 'insight_workout_pending',
      title: 'No completed workouts logged in this period',
      reason: `0 completed sessions recorded since ${cutoff}.`,
      actionLabel: 'Start Today’s Workout',
      sectionId: 'wellness',
    });
  }

  if (metrics.monthlyIncome > 0 && metrics.monthlyExpenses > metrics.monthlyIncome * 0.8) {
    candidateInsights.push({
      id: 'insight_spending_high',
      title: 'Monthly spending is approaching monthly income',
      reason: `Expenses (${formatCurrency(metrics.monthlyExpenses, params.currency)}) are over 80% of income (${formatCurrency(metrics.monthlyIncome, params.currency)}).`,
      actionLabel: 'Review Cash Flow',
      sectionId: 'finance',
    });
  }

  if (expiringDocs > 0) {
    candidateInsights.push({
      id: 'insight_docs_expiring',
      title: `${expiringDocs} document reminder(s) need attention`,
      reason: 'Marked EXPIRING_SOON or EXPIRED in Life Administration.',
      actionLabel: 'Check Life Admin',
      sectionId: 'lifeadmin',
    });
  }

  if (hasNutritionData && calTarget && todayCalories > 0 && todayCalories < calTarget * 0.5) {
    candidateInsights.push({
      id: 'insight_nutrition_low',
      title: 'Calorie intake is below half of today’s target',
      reason: `${Math.round(todayCalories)} / ${calTarget} kcal logged today.`,
      actionLabel: 'Log Meal',
      sectionId: 'wellness',
    });
  }

  const dismissed = new Set(params.dismissedInsightIds || []);
  const insights = candidateInsights.filter((i) => !dismissed.has(i.id)).slice(0, 2);

  const completedGoals = params.goals.filter(
    (g) => g.isAchieved || (g.targetAmount > 0 && g.currentSaved >= g.targetAmount)
  ).length;

  return {
    timeframe: params.timeframe,
    sections: [
      financeSection,
      fitnessSection,
      nutritionSection,
      productivitySection,
      learningSection,
      lifeAdminSection,
    ],
    completedGoals,
    totalGoals: params.goals.length,
    completedTasks,
    totalTasks,
    pendingTasks,
    recentActivities,
    insights,
  };
}

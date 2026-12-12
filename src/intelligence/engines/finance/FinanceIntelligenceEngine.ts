import { computeMonthlyFinanceMetrics, computeExplainableHealthScore } from '@/services/financeCalculations';
import type { Asset, Bill, Currency, DebtItem, ExpenseItem, GoalItem, IncomeItem, InsurancePolicy, Transaction } from '@/types/finance';
import { AdaptiveProfileService } from '../../adaptive/AdaptiveProfileService';
import { RecommendationManager, IntelligenceRecommendation } from '../../core/RecommendationManager';

export interface FinanceIntelligenceReport {
  hasSufficientData: boolean;
  monthlyIncome: number;
  monthlyExpenses: number;
  savingsRatePct: number;
  healthScore: number;
  topSpendCategory: string | null;
  recurringMerchants: Array<{ merchant: string; count: number; avgAmount: number }>;
  unusualExpenses: Array<{ id: string; title: string; amount: number; reason: string }>;
  recommendations: IntelligenceRecommendation[];
}

export function analyzeFinanceIntelligence(params: {
  assets: Asset[];
  transactions: Transaction[];
  expenses: ExpenseItem[];
  incomes: IncomeItem[];
  debts: DebtItem[];
  policies: InsurancePolicy[];
  goals: GoalItem[];
  bills: Bill[];
  currency: Currency;
  emergencyTargetMonths?: number;
}): FinanceIntelligenceReport {
  const metrics = computeMonthlyFinanceMetrics({
    assets: params.assets,
    debts: params.debts,
    expenses: params.expenses,
    incomes: params.incomes,
    transactions: params.transactions,
  });

  const health = computeExplainableHealthScore({
    metrics,
    assets: params.assets,
    policies: params.policies,
  });

  const totalRecords = params.expenses.length + params.transactions.length + params.incomes.length;
  const hasSufficientData = totalRecords >= 3;

  // Category spending breakdown & personal baseline update
  const catTotals: Record<string, number> = {};
  for (const e of params.expenses) {
    catTotals[e.category] = (catTotals[e.category] || 0) + e.amount;
  }
  const sortedCats = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
  const topSpendCategory = sortedCats[0]?.[0] ?? null;

  if (hasSufficientData && AdaptiveProfileService.isEnabled()) {
    AdaptiveProfileService.updateNumericBaseline('finance_monthly_spend', metrics.monthlyExpenses);
    AdaptiveProfileService.updateNumericBaseline('finance_savings_rate', metrics.savingsRatePercent);
  }

  // Recurring expense title detection (appears >= 2 times)
  const merchantGroups = new Map<string, number[]>();
  for (const exp of params.expenses) {
    const key = (exp.title || '').trim().toUpperCase();
    if (!key) continue;
    const arr = merchantGroups.get(key) || [];
    arr.push(exp.amount);
    merchantGroups.set(key, arr);
  }
  const recurringMerchants: Array<{ merchant: string; count: number; avgAmount: number }> = [];
  merchantGroups.forEach((amounts, merchant) => {
    if (amounts.length >= 2) {
      const avg = amounts.reduce((s, a) => s + a, 0) / amounts.length;
      recurringMerchants.push({ merchant, count: amounts.length, avgAmount: Math.round(avg * 100) / 100 });
    }
  });

  // Statistical outlier detection (flag for review, never label fraudulent)
  const unusualExpenses: Array<{ id: string; title: string; amount: number; reason: string }> = [];
  if (params.expenses.length >= 5) {
    const amounts = params.expenses.map((e) => e.amount);
    const mean = amounts.reduce((s, a) => s + a, 0) / amounts.length;
    const variance = amounts.reduce((s, a) => s + (a - mean) ** 2, 0) / amounts.length;
    const std = Math.sqrt(variance);
    const threshold = mean + Math.max(std * 2, mean * 1.5);
    for (const e of params.expenses) {
      if (e.amount > threshold && e.amount > 0) {
        unusualExpenses.push({
          id: e.id,
          title: e.title,
          amount: e.amount,
          reason: `Exceeds your typical expense baseline (${mean.toFixed(0)}) by > 2x`,
        });
      }
    }
  }

  const recommendations: IntelligenceRecommendation[] = [];
  if (hasSufficientData && metrics.monthlyIncome > 0 && metrics.savingsRatePercent < 20) {
    const rec = RecommendationManager.upsert({
      id: 'rec_fin_savings_rate',
      dedupKey: 'fin_savings_rate_low',
      domain: 'finance',
      title: 'Savings rate below 20% target',
      reason: `Your current monthly savings rate is ${metrics.savingsRatePercent.toFixed(1)}% based on deterministic ledger totals.`,
      evidence: [
        `Monthly income: ${metrics.monthlyIncome.toFixed(2)}`,
        `Monthly expenses: ${metrics.monthlyExpenses.toFixed(2)}`,
        topSpendCategory ? `Highest category: ${topSpendCategory}` : 'Multiple expense categories',
      ],
      confidence: 0.88,
      actionLabel: 'Review Expenses',
      targetSection: 'finance',
    });
    if (rec) recommendations.push(rec);
  }

  const overdueBills = params.bills.filter((b) => b.status === 'OVERDUE');
  if (overdueBills.length > 0) {
    const rec = RecommendationManager.upsert({
      id: 'rec_fin_overdue_bills',
      dedupKey: 'fin_overdue_bills',
      domain: 'finance',
      title: `${overdueBills.length} overdue bill(s) need attention`,
      reason: 'Overdue recurring bills may incur late fees or impact your cash-flow health score.',
      evidence: overdueBills.slice(0, 3).map((b) => `${b.name}: due ${b.nextDueDate}`),
      confidence: 0.96,
      actionLabel: 'View Bills',
      targetSection: 'finance',
    });
    if (rec) recommendations.push(rec);
  }

  return {
    hasSufficientData,
    monthlyIncome: metrics.monthlyIncome,
    monthlyExpenses: metrics.monthlyExpenses,
    savingsRatePct: metrics.savingsRatePercent,
    healthScore: health.totalScore,
    topSpendCategory,
    recurringMerchants,
    unusualExpenses,
    recommendations,
  };
}

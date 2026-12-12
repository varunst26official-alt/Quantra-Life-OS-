import type {
  Asset,
  DebtItem,
  ExpenseItem,
  FinancialHealthScore,
  IncomeItem,
  InsurancePolicy,
  Transaction,
} from '@/types/finance';

export interface MonthlyFinanceMetrics {
  monthKey: string; // YYYY-MM
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlySavings: number;
  savingsRatePercent: number;
  totalAssetsValue: number;
  liquidAssetsValue: number;
  totalDebtBalance: number;
  totalMonthlyEmi: number;
  netWorth: number;
  emergencyRunwayMonths: number;
  debtToIncomePercent: number;
}

export interface HealthPillarDetail {
  id: 'savings' | 'emergency' | 'debt' | 'diversification' | 'insurance';
  label: string;
  score: number;
  maxScore: number;
  explanation: string;
}

export interface ExplainableHealthScore extends FinancialHealthScore {
  pillars: HealthPillarDetail[];
}

export function getMonthKey(dateLike?: string | Date): string {
  const d = dateLike ? new Date(dateLike) : new Date();
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getAssetMarketValue(asset: Asset): number {
  return Math.max(0, (Number(asset.quantity) || 0) * (Number(asset.currentMarketPrice) || 0));
}

export function computeMonthlyFinanceMetrics(params: {
  assets: Asset[];
  debts: DebtItem[];
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  transactions?: Transaction[];
  referenceMonth?: string;
}): MonthlyFinanceMetrics {
  const monthKey = params.referenceMonth || getMonthKey();

  const totalAssetsValue = params.assets.reduce(
    (sum, a) => sum + getAssetMarketValue(a),
    0
  );
  const liquidAssetsValue = params.assets
    .filter(
      (a) =>
        a.category === 'LIQUID_CASH' ||
        a.category === 'FIXED_DEPOSIT' ||
        a.category === 'MUTUAL_FUNDS'
    )
    .reduce((sum, a) => sum + getAssetMarketValue(a), 0);

  const totalDebtBalance = params.debts.reduce(
    (sum, d) => sum + Math.max(0, Number(d.currentOutstanding) || 0),
    0
  );
  const totalMonthlyEmi = params.debts.reduce(
    (sum, d) => sum + Math.max(0, Number(d.monthlyEmi) || 0),
    0
  );

  // Sum incomes & expenses for the target month (falling back to all if no month-dated entries exist)
  const monthIncomes = params.incomes.filter((i) => !i.date || i.date.startsWith(monthKey));
  const monthExpenses = params.expenses.filter((e) => !e.date || e.date.startsWith(monthKey));

  const monthlyIncome = (monthIncomes.length ? monthIncomes : params.incomes).reduce(
    (sum, i) => sum + Math.max(0, Number(i.amount) || 0),
    0
  );
  const monthlyExpenses = (monthExpenses.length ? monthExpenses : params.expenses).reduce(
    (sum, e) => sum + Math.max(0, Number(e.amount) || 0),
    0
  );

  const monthlySavings = monthlyIncome - monthlyExpenses;
  const savingsRatePercent =
    monthlyIncome > 0 ? Math.round((monthlySavings / monthlyIncome) * 1000) / 10 : 0;

  const essentialMonthlySpend = Math.max(1, monthlyExpenses + totalMonthlyEmi);
  const emergencyRunwayMonths =
    Math.round((liquidAssetsValue / essentialMonthlySpend) * 10) / 10;

  const debtToIncomePercent =
    monthlyIncome > 0 ? Math.round((totalMonthlyEmi / monthlyIncome) * 1000) / 10 : 0;

  return {
    monthKey,
    monthlyIncome,
    monthlyExpenses,
    monthlySavings,
    savingsRatePercent,
    totalAssetsValue,
    liquidAssetsValue,
    totalDebtBalance,
    totalMonthlyEmi,
    netWorth: totalAssetsValue - totalDebtBalance,
    emergencyRunwayMonths,
    debtToIncomePercent,
  };
}

export function computeExplainableHealthScore(params: {
  metrics: MonthlyFinanceMetrics;
  assets: Asset[];
  policies: InsurancePolicy[];
}): ExplainableHealthScore {
  const { metrics, assets, policies } = params;

  // 1. Savings Rate (25 pts)
  const savingsScore = Math.max(
    0,
    Math.min(25, Math.round((Math.max(0, metrics.savingsRatePercent) / 30) * 25))
  );

  // 2. Emergency Runway (25 pts -> 6 months = full 25)
  const emergencyScore = Math.max(
    0,
    Math.min(25, Math.round((metrics.emergencyRunwayMonths / 6) * 25))
  );

  // 3. Debt-to-Income (20 pts -> <= 15% = 20, >= 50% = 0)
  const dtiScore =
    metrics.monthlyIncome === 0 && metrics.totalDebtBalance === 0
      ? 20
      : Math.max(
          0,
          Math.min(20, Math.round(((50 - Math.min(50, metrics.debtToIncomePercent)) / 35) * 20))
        );

  // 4. Diversification (15 pts -> distinct asset categories)
  const categories = new Set(
    assets.filter((a) => getAssetMarketValue(a) > 0).map((a) => a.category)
  );
  const diversificationScore = Math.min(15, categories.size * 4);

  // 5. Insurance Protection (15 pts -> active policies)
  const activePolicies = policies.filter((p) => p.status === 'ACTIVE').length;
  const insuranceScore = Math.min(15, activePolicies * 7 + (activePolicies > 0 ? 1 : 0));

  const totalScore =
    savingsScore + emergencyScore + dtiScore + diversificationScore + insuranceScore;

  const rating: FinancialHealthScore['rating'] =
    totalScore >= 80
      ? 'EXCELLENT'
      : totalScore >= 60
      ? 'GOOD'
      : totalScore >= 40
      ? 'FAIR'
      : 'NEEDS_ATTENTION';

  const pillars: HealthPillarDetail[] = [
    {
      id: 'savings',
      label: 'Monthly Savings Rate',
      score: savingsScore,
      maxScore: 25,
      explanation: `${metrics.savingsRatePercent}% savings rate (target ≥ 30%).`,
    },
    {
      id: 'emergency',
      label: 'Emergency Runway',
      score: emergencyScore,
      maxScore: 25,
      explanation: `${metrics.emergencyRunwayMonths} months of liquid coverage (target 6 months).`,
    },
    {
      id: 'debt',
      label: 'Debt-to-Income Ratio',
      score: dtiScore,
      maxScore: 20,
      explanation: `${metrics.debtToIncomePercent}% of monthly income goes to EMIs (healthy ≤ 20%).`,
    },
    {
      id: 'diversification',
      label: 'Asset Diversification',
      score: diversificationScore,
      maxScore: 15,
      explanation: `Spread across ${categories.size} active asset classes.`,
    },
    {
      id: 'insurance',
      label: 'Insurance Coverage',
      score: insuranceScore,
      maxScore: 15,
      explanation: `${activePolicies} active protection polic${activePolicies === 1 ? 'y' : 'ies'}.`,
    },
  ];

  const keyRecommendations: string[] = [];
  if (emergencyScore < 15) {
    keyRecommendations.push('Build your liquid emergency fund toward 6 months of essential expenses.');
  }
  if (dtiScore < 12) {
    keyRecommendations.push('Prioritize high-interest debt prepayment to bring EMIs below 25% of income.');
  }
  if (savingsScore < 15) {
    keyRecommendations.push('Review discretionary monthly spending to lift your savings rate above 20%.');
  }
  if (insuranceScore < 10) {
    keyRecommendations.push('Verify active health and term-life coverage in Financial Protection.');
  }

  return {
    totalScore,
    rating,
    pillarScores: {
      savingsRate: { score: savingsScore, maxScore: 25, detail: pillars[0].explanation },
      emergencyRunway: { score: emergencyScore, maxScore: 25, detail: pillars[1].explanation },
      debtLoad: { score: dtiScore, maxScore: 20, detail: pillars[2].explanation },
      diversification: { score: diversificationScore, maxScore: 15, detail: pillars[3].explanation },
      insuranceProtection: { score: insuranceScore, maxScore: 15, detail: pillars[4].explanation },
    },
    keyRecommendations,
    pillars,
  };
}

/**
 * Deterministic fingerprint for statement/UPI/CSV transaction deduplication.
 * Uses normalized date + amount in minor units + type + normalized description/symbol.
 */
export function createTransactionFingerprint(tx: {
  date: string;
  amount?: number;
  totalAmount?: number;
  type: string;
  description?: string;
  symbol?: string;
}): string {
  const datePart = String(tx.date || '').slice(0, 10);
  const rawAmt = tx.totalAmount ?? tx.amount ?? 0;
  const minorUnits = Math.round(Math.abs(Number(rawAmt) || 0) * 100);
  const typePart = String(tx.type || '').toUpperCase().trim();
  const labelPart = String(tx.symbol || tx.description || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 32);
  return `${datePart}|${minorUnits}|${typePart}|${labelPart}`;
}

export function deduplicateIncomingTransactions<
  T extends { date: string; amount?: number; totalAmount?: number; type: string; description?: string; symbol?: string }
>(existing: T[], incoming: T[]): { unique: T[]; duplicates: T[] } {
  const seen = new Set(existing.map((item) => createTransactionFingerprint(item)));
  const unique: T[] = [];
  const duplicates: T[] = [];

  for (const item of incoming) {
    const fp = createTransactionFingerprint(item);
    if (seen.has(fp)) {
      duplicates.push(item);
    } else {
      seen.add(fp);
      unique.push(item);
    }
  }
  return { unique, duplicates };
}

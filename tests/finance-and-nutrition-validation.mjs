import assert from 'node:assert/strict';
import {
  computeMonthlyFinanceMetrics,
  computeExplainableHealthScore,
  deduplicateIncomingTransactions,
} from '../node_modules/.tmp-finance-calc.mjs';
import {
  calculateFromPer100g,
  calculateFromServing,
  summarizeDailyNutrition,
  searchVerifiedFoods,
  validateBarcodeFormat,
  parseOpenFoodFactsProduct,
} from '../node_modules/.tmp-nutrition-svc.mjs';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

// ── Finance Tests ────────────────────────────────────────────────────────────
test('Finance: single-source monthly metrics & savings rate', () => {
  const m = computeMonthlyFinanceMetrics({
    assets: [
      { id: 'a1', category: 'LIQUID_CASH', quantity: 1, currentMarketPrice: 180000 },
      { id: 'a2', category: 'EQUITY', quantity: 100, currentMarketPrice: 5000 },
    ],
    debts: [{ id: 'd1', currentOutstanding: 100000, monthlyEmi: 10000 }],
    incomes: [{ id: 'i1', amount: 100000, date: '2026-12-01' }],
    expenses: [{ id: 'e1', amount: 40000, date: '2026-12-05' }],
    referenceMonth: '2026-12',
  });
  assert.equal(m.monthlyIncome, 100000);
  assert.equal(m.monthlyExpenses, 40000);
  assert.equal(m.monthlySavings, 60000);
  assert.equal(m.savingsRatePercent, 60);
  assert.equal(m.netWorth, 580000);
  assert.equal(m.debtToIncomePercent, 10);
});

test('Finance: explainable 5-pillar health score sums to totalScore', () => {
  const assets = [
    { id: 'a1', category: 'LIQUID_CASH', quantity: 1, currentMarketPrice: 300000 },
    { id: 'a2', category: 'EQUITY', quantity: 1, currentMarketPrice: 300000 },
  ];
  const metrics = computeMonthlyFinanceMetrics({
    assets,
    debts: [],
    incomes: [{ id: 'i1', amount: 100000, date: '2026-12-01' }],
    expenses: [{ id: 'e1', amount: 50000, date: '2026-12-02' }],
    referenceMonth: '2026-12',
  });
  const health = computeExplainableHealthScore({
    metrics,
    assets,
    policies: [{ id: 'p1', status: 'ACTIVE' }],
  });
  const pillarSum = health.pillars.reduce((acc, p) => acc + p.score, 0);
  assert.equal(health.totalScore, pillarSum);
  assert.equal(health.pillars.length, 5);
});

test('Finance: statement re-import prevents duplicate transactions', () => {
  const existing = [
    { date: '2026-12-01', amount: 1250.5, type: 'DEBIT', description: 'UPI-SWIGGY-123' },
  ];
  const incoming = [
    { date: '2026-12-01', amount: 1250.5, type: 'DEBIT', description: 'UPI-SWIGGY-123' },
    { date: '2026-12-02', amount: 499, type: 'DEBIT', description: 'AMAZON PAY' },
  ];
  const { unique, duplicates } = deduplicateIncomingTransactions(existing, incoming);
  assert.equal(unique.length, 1);
  assert.equal(duplicates.length, 1);
});

// ── Nutrition & Calorie Tests ────────────────────────────────────────────────
test('Nutrition: deterministic per-100g and per-serving calculations', () => {
  const per100 = { calories: 130, proteinGrams: 3.8, carbsGrams: 26.5, fatGrams: 0.6, fiberGrams: 1.4 };
  const c = calculateFromPer100g(per100, 150);
  assert.equal(c.calories, 195);
  assert.equal(c.proteinGrams, 5.7);
  assert.equal(c.carbsGrams, 39.8);

  const serv = calculateFromServing({ calories: 200, proteinGrams: 10, carbsGrams: 20, fatGrams: 8 }, 1.5);
  assert.equal(serv.calories, 300);
  assert.equal(serv.proteinGrams, 15);
});

test('Nutrition: daily summary totals match meal entries & remaining calories', () => {
  const today = new Date().toISOString().split('T')[0];
  const summary = summarizeDailyNutrition({
    mealLogs: [
      { id: '1', date: today, mealType: 'BREAKFAST', name: 'Idli', calories: 260, proteinGrams: 8, carbsGrams: 50, fatGrams: 2 },
      { id: '2', date: today, mealType: 'LUNCH', name: 'Chicken Biryani', calories: 500, proteinGrams: 28, carbsGrams: 55, fatGrams: 17 },
    ],
    targetCalories: 2200,
    proteinTarget: 140,
    carbsTarget: 230,
    fatTarget: 65,
    date: today,
  });
  assert.equal(summary.consumedCalories, 760);
  assert.equal(summary.remainingCalories, 1440);
  assert.equal(summary.proteinConsumed, 36);
  assert.equal(summary.byMealType.BREAKFAST.calories, 260);
  assert.equal(summary.byMealType.LUNCH.calories, 500);
});

test('Nutrition: Indian & global food search returns verified items', () => {
  for (const q of ['idli', 'dosa', 'sambar', 'chapati', 'biryani', 'oats']) {
    const res = searchVerifiedFoods(q);
    assert.ok(res.length >= 1, `Expected verified food results for "${q}"`);
  }
});

test('Nutrition: barcode validation & Open Food Facts parser', () => {
  assert.equal(validateBarcodeFormat('8901058852429'), true); // EAN-13
  assert.equal(validateBarcodeFormat('12345678'), true); // EAN-8
  assert.equal(validateBarcodeFormat('abc123'), false);

  const notFound = parseOpenFoodFactsProduct({ status: 0 }, '00000000');
  assert.equal(notFound.found, false);

  const valid = parseOpenFoodFactsProduct(
    {
      status: 1,
      product: {
        product_name: 'Rolled Oats',
        brands: 'Quaker',
        serving_size: '40g',
        nutriments: {
          'energy-kcal_100g': 380,
          proteins_100g: 13,
          carbohydrates_100g: 67,
          fat_100g: 7,
        },
      },
    },
    '8901058852429'
  );
  assert.equal(valid.found, true);
  assert.equal(valid.productName, 'Rolled Oats');
  assert.equal(valid.per100g?.calories, 380);
  assert.equal(valid.servingSizeGrams, 40);
});

console.log(`\nAll ${passed} finance & nutrition validation tests passed!`);

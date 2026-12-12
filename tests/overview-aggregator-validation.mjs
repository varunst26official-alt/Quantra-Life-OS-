import assert from 'node:assert/strict';
import { buildOverviewDashboardData } from '../node_modules/.tmp-overview-agg.mjs';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const emptyBase = {
  timeframe: 'week',
  currency: 'INR',
  assets: [],
  debts: [],
  incomes: [],
  expenses: [],
  transactions: [],
  goals: [],
  tasks: [],
  wellness: {
    heightCm: 0,
    weightKg: 0,
    targetWeightKg: 0,
    workoutMinutesLogged: 0,
    caloriesLogged: 0,
    caloriesTarget: 2200,
    waterLitersLogged: 0,
    waterTargetLiters: 3,
    sleepHours: 7,
  },
  workoutSessions: [],
  recommendedSessionsPerWeek: 4,
  mealLogs: [],
  learningItems: [],
  learningBooks: [],
  documents: [],
  adminChecklists: [],
  focusSessions: [],
  now: new Date('2026-12-12T12:00:00Z'),
};

test('Missing data returns no_data and null percentage (never fake 0%)', () => {
  const data = buildOverviewDashboardData(emptyBase);
  assert.equal(data.sections.length, 6);
  for (const s of data.sections) {
    assert.equal(s.status, 'no_data', `Expected no_data for ${s.sectionName}`);
    assert.equal(s.progressPercentage, null);
  }
  assert.equal(data.recentActivities.length, 0);
});

test('Real domain records compute accurate section percentages, activities & insights', () => {
  const today = '2026-12-12';
  const data = buildOverviewDashboardData({
    ...emptyBase,
    incomes: [{ id: 'i1', amount: 100000, date: today }],
    expenses: [{ id: 'e1', amount: 85000, date: today }],
    goals: [{ id: 'g1', title: 'Emergency Fund', currentSaved: 50000, targetAmount: 100000, targetDate: '2027-01-01' }],
    tasks: [
      { id: 't1', title: 'Review budget', category: 'FINANCE', priority: 'HIGH', status: 'COMPLETED' },
      { id: 't2', title: 'Complete workout', category: 'WELLNESS', priority: 'HIGH', status: 'TODO' },
    ],
    workoutSessions: [
      { id: 'w1', date: today, splitName: 'Upper Push', durationMinutes: 40, totalSets: 12, totalTonnage: 1200, sets: [] },
      { id: 'w2', date: '2026-12-10', splitName: 'Lower Body', durationMinutes: 45, totalSets: 14, totalTonnage: 1800, sets: [] },
      { id: 'w3', date: '2026-12-08', splitName: 'Cardio', durationMinutes: 30, totalSets: 1, totalTonnage: 0, sets: [] },
      { id: 'w4', date: '2026-12-07', splitName: 'Pull', durationMinutes: 40, totalSets: 12, totalTonnage: 1100, sets: [] },
    ],
    mealLogs: [
      { id: 'm1', date: today, mealType: 'BREAKFAST', name: 'Idli', calories: 400, proteinGrams: 12, carbsGrams: 75, fatGrams: 3, verificationStatus: 'VERIFIED' },
    ],
    learningItems: [
      { id: 'l1', title: 'TypeScript', field: 'Eng', progressPercent: 50, hoursSpent: 10, targetHours: 20, status: 'IN_PROGRESS' },
    ],
    documents: [
      { id: 'd1', title: 'Passport', category: 'ID_CARD', documentNumber: 'X123', status: 'EXPIRING_SOON', authority: 'Gov' },
    ],
    adminChecklists: [
      { id: 'c1', title: 'Renew policy', category: 'FINANCE', isCompleted: true },
    ],
  });

  const fin = data.sections.find((s) => s.sectionName === 'Finance');
  const fit = data.sections.find((s) => s.sectionName === 'Fitness & Wellness');
  const nut = data.sections.find((s) => s.sectionName === 'Nutrition');
  const prod = data.sections.find((s) => s.sectionName === 'Productivity');
  const learn = data.sections.find((s) => s.sectionName === 'Learning & Career');
  const admin = data.sections.find((s) => s.sectionName === 'Life Administration');

  assert.equal(fin?.progressPercentage, 50);
  assert.equal(fit?.progressPercentage, 100);
  assert.equal(fit?.status, 'completed');
  assert.equal(nut?.currentValue, 400);
  assert.equal(prod?.progressPercentage, 50);
  assert.equal(learn?.progressPercentage, 50);
  assert.equal(admin?.status, 'attention');

  assert.ok(data.recentActivities.length <= 5 && data.recentActivities.length > 0);
  assert.ok(data.insights.length <= 2 && data.insights.length > 0);

  // Dismissing an insight removes it
  const firstId = data.insights[0].id;
  const afterDismiss = buildOverviewDashboardData({
    ...emptyBase,
    incomes: [{ id: 'i1', amount: 100000, date: today }],
    expenses: [{ id: 'e1', amount: 85000, date: today }],
    dismissedInsightIds: [firstId],
  });
  assert.ok(!afterDismiss.insights.some((i) => i.id === firstId));
});

console.log(`\nAll ${passed} overview aggregator tests passed!`);

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSystemActionIntent } from '../node_modules/.tmp-action-parser.mjs';
import { parseTradeIntent } from '../node_modules/.tmp-trade-parser.mjs';
import { TRAINED_FOOD_NUTRITION } from '../node_modules/.tmp-food-vision.mjs';

// 1. System Action Intent AI Benchmark
const actionCases = [
  { prompt: 'drank 500ml water', expected: 'LOG_WATER' },
  { prompt: 'log 1.5L of water', expected: 'LOG_WATER' },
  { prompt: 'add 250ml water', expected: 'LOG_WATER' },
  { prompt: 'add task pay electricity bill', expected: 'CREATE_TASK' },
  { prompt: 'create task call bank tomorrow', expected: 'CREATE_TASK' },
  { prompt: 'logged 45 min workout', expected: 'LOG_WORKOUT' },
  { prompt: 'log 30 mins cardio', expected: 'LOG_WORKOUT' },
  { prompt: 'mark task pay electricity bill complete', expected: 'TOGGLE_TASK' },
];

let actionCorrect = 0;
for (const c of actionCases) {
  const res = parseSystemActionIntent(c.prompt);
  if (res?.actionType === c.expected) actionCorrect++;
}
const actionAcc = (actionCorrect / actionCases.length) * 100;
console.log(`System Action AI Accuracy: ${actionCorrect}/${actionCases.length} (${actionAcc.toFixed(1)}%)`);
assert.ok(actionAcc >= 80, `System Action AI accuracy ${actionAcc}% < 80%`);

// 2. Trade & Finance Intent AI Benchmark
const tradeCases = [
  { prompt: 'Buy 10 Reliance', expected: 'BUY' },
  { prompt: 'Buy 20 shares of TCS at 4050', expected: 'BUY' },
  { prompt: 'Sell 5 Apple', expected: 'SELL' },
  { prompt: 'Start monthly SIP of 10000 in Nifty 50', expected: 'SIP' },
  { prompt: 'Spent 25000 on rent', expected: 'EXPENSE' },
  { prompt: 'Paid 450 for groceries', expected: 'EXPENSE' },
  { prompt: 'Log 180000 salary income', expected: 'INCOME' },
  { prompt: 'Earned 25000 freelance income', expected: 'INCOME' },
];

let tradeCorrect = 0;
for (const c of tradeCases) {
  const res = parseTradeIntent(c.prompt, 'INR');
  const actual = res?.actionType === 'TRADE' ? res?.tradeType : res?.actionType;
  if (actual === c.expected) tradeCorrect++;
}
const tradeAcc = (tradeCorrect / tradeCases.length) * 100;
console.log(`Trade & Finance Intent AI Accuracy: ${tradeCorrect}/${tradeCases.length} (${tradeAcc.toFixed(1)}%)`);
assert.ok(tradeAcc >= 80, `Trade Intent AI accuracy ${tradeAcc}% < 80%`);

// 3. Local Food Vision ONNX Model Accuracy & Coverage Gate
const meta = JSON.parse(fs.readFileSync('public/models/quantra-food-labels.json', 'utf8'));
console.log(
  `Food Vision ONNX (${meta.numClasses} classes): Overall Top-1 = ${meta.valTop1Accuracy}%, Top-3 = ${meta.valTop3Accuracy}%, South Indian Top-1 = ${meta.southIndianTop1Accuracy}%`
);
assert.ok(meta.valTop1Accuracy >= 80, `Food Vision Overall Top-1 ${meta.valTop1Accuracy}% < 80%`);
assert.ok(meta.southIndianTop1Accuracy >= 80, `South Indian Top-1 ${meta.southIndianTop1Accuracy}% < 80%`);

for (const raw of meta.rawLabels) {
  assert.ok(TRAINED_FOOD_NUTRITION[raw], `Missing nutrition profile for trained class "${raw}"`);
}
console.log(`Verified nutrition coverage for all ${meta.rawLabels.length} trained food classes!`);

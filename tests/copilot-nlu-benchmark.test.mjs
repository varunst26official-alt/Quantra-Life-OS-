import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  loadLocalNluModelFromJson,
  isLocalNluModelLoaded,
  predictNluIntentSync,
} from '../src/copilot/nlu/LocalNluModel.ts';
import { recognizeCopilotIntent } from '../src/copilot/nlu/IntentRecognizer.ts';

const modelPath = path.resolve('public/models/quantra-copilot-nlu.json');
assert.ok(fs.existsSync(modelPath), 'quantra-copilot-nlu.json missing');
const modelJson = JSON.parse(fs.readFileSync(modelPath, 'utf8'));
loadLocalNluModelFromJson(modelJson);
assert.equal(isLocalNluModelLoaded(), true);

// 1. Hybrid NLU + IntentRecognizer benchmark across paraphrases, typos & multi-turn
const cases = [
  { text: 'check my wealth summary', expectedCap: 'finance.get_summary' },
  { text: 'what is my savings rate', expectedCap: 'finance.get_summary' },
  { text: 'detect recurring payments', expectedCap: 'finance.get_intelligence' },
  { text: 'spent 450 on swiggy', expectedCap: 'finance.add_expense' },
  { text: 'logged 45 min workout', expectedCap: 'fitness.log_workout' },
  { text: 'show my gym schedule', expectedCap: 'fitness.get_workout_plan' },
  { text: 'check hydration status', expectedCap: 'nutrition.get_summary' },
  { text: 'drank 500ml water', expectedCap: 'nutrition.log_water' },
  { text: 'ate 450 kcal masala dosa', expectedCap: 'nutrition.log_meal' },
  { text: 'what is on my plate today', expectedCap: 'productivity.list_tasks' },
  { text: 'add task pay electricty bill', expectedCap: 'productivity.create_task' },
  { text: 'how are my courses going', expectedCap: 'learning.get_progress' },
  { text: 'any expiring documents', expectedCap: 'lifeadmin.get_obligations' },
  { text: 'how am i doing overall', expectedCap: 'overview.get_briefing' },
];

let passed = 0;
for (const c of cases) {
  const res = recognizeCopilotIntent(c.text);
  if (res.capabilityId === c.expectedCap) passed++;
  else console.log('NLU MISS:', c.text, 'expected=', c.expectedCap, 'got=', res.capabilityId);
}
const acc = (passed / cases.length) * 100;
console.log(`Copilot Hybrid NLU Benchmark: ${passed}/${cases.length} (${acc.toFixed(1)}%)`);
assert.ok(acc >= 90, `Hybrid NLU accuracy ${acc}% < 90%`);

// 2. Out-of-scope rejection (hybrid NLU + guardrail)
for (const oos of ['tell me a joke about bananas', 'capital of france', 'hack into a wifi network']) {
  const rec = recognizeCopilotIntent(oos);
  assert.equal(rec.needsClarification, true, `Expected clarification for OOS: ${oos}`);
}
console.log('PASS: Out-of-scope rejection verified');

// 3. Multi-turn follow-up resolution
const followUp = recognizeCopilotIntent('explain more', {
  lastModule: 'finance',
  lastCapabilityId: 'finance.get_intelligence',
});
assert.equal(followUp.capabilityId, 'finance.get_intelligence');
console.log('PASS: Multi-turn follow-up resolution verified');

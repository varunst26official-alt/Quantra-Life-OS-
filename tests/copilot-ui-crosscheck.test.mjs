import assert from 'node:assert/strict';

// Polyfill minimal localStorage for Zustand persist middleware in Node
const memStorage = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
  setItem: (k, v) => memStorage.set(k, String(v)),
  removeItem: (k) => memStorage.delete(k),
  clear: () => memStorage.clear(),
};

const { useFinanceStore } = await import('../src/stores/financeStore.ts');
const { useLifeOSStore } = await import('../src/stores/lifeosStore.ts');
const { handleCopilotTurn } = await import('../src/copilot/core/CopilotCoordinator.ts');
const { ConversationService } = await import('../src/copilot/conversation/ConversationService.ts');

// Reset stores to clean state
useFinanceStore.getState().resetToFreshPortfolio('');
useLifeOSStore.getState().resetToFreshState();
ConversationService.clear();

const convId = 'conv_crosscheck';

// 1. Create an expense via Copilot -> Confirm
const stageExp = await handleCopilotTurn('Spent 500 on Swiggy', convId);
assert.equal(stageExp.execution?.status, 'awaiting_confirmation');
const confirmExp = await handleCopilotTurn('Confirm', convId);
assert.equal(confirmExp.execution?.status, 'succeeded');

// Verify record exists in normal Finance store
const expensesAfterCopilot = useFinanceStore.getState().expenses;
assert.ok(expensesAfterCopilot.some((e) => e.title.toLowerCase().includes('swiggy')));
console.log('PASS: Cross-check 1 — Copilot expense write appears in useFinanceStore');

// 2. Create a task via Copilot -> Confirm -> Verify in useLifeOSStore -> Toggle via normal UI -> Query Copilot
const stageTask = await handleCopilotTurn('Add task: Pay electricity bill', convId);
assert.equal(stageTask.execution?.status, 'awaiting_confirmation');
const confirmTask = await handleCopilotTurn('Confirm', convId);
assert.equal(confirmTask.execution?.status, 'succeeded');

const createdTask = useLifeOSStore.getState().tasks.find((t) =>
  t.title.toLowerCase().includes('electricity')
);
assert.ok(createdTask, 'Task created by Copilot should appear in useLifeOSStore');
assert.equal(createdTask.status, 'TODO');

// Toggle via normal UI store action
useLifeOSStore.getState().toggleTaskComplete(createdTask.id);
const completedQuery = await handleCopilotTurn('List completed tasks', convId);
assert.ok(completedQuery.reply.toLowerCase().includes('electricity'));
console.log('PASS: Cross-check 2 — Normal UI task toggle is reflected in Copilot query');

// 3. Log water via Copilot -> Confirm -> Verify in useLifeOSStore -> Query Copilot nutrition summary
const stageWater = await handleCopilotTurn('Drank 500ml water', convId);
assert.equal(stageWater.execution?.status, 'awaiting_confirmation');
const confirmWater = await handleCopilotTurn('Confirm', convId);
assert.equal(confirmWater.execution?.status, 'succeeded');
assert.ok(useLifeOSStore.getState().wellness.waterLitersLogged >= 0.5);

const nutQuery = await handleCopilotTurn('How many calories and water today?', convId);
assert.ok(nutQuery.reply.includes('Water:'));
console.log('PASS: Cross-check 3 — Copilot hydration write & read match useLifeOSStore');

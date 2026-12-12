import assert from 'node:assert/strict';
import { AppEventBus } from '../src/intelligence/events/AppEventBus.ts';
import { AdaptiveProfileService } from '../src/intelligence/adaptive/AdaptiveProfileService.ts';
import { FeedbackLearningService } from '../src/intelligence/adaptive/FeedbackLearningService.ts';
import { RecommendationManager } from '../src/intelligence/core/RecommendationManager.ts';
import { IntelligenceRepository } from '../src/intelligence/storage/IntelligenceRepository.ts';
import { QUANTRA_MODEL_REGISTRY } from '../src/intelligence/models/ModelRegistry.ts';
import { getCapability, listCapabilities } from '../src/copilot/capabilities/CapabilityRegistry.ts';
import { executeCapability } from '../src/copilot/capabilities/CapabilityExecutor.ts';
import { ConfirmationManager } from '../src/copilot/safety/ConfirmationManager.ts';
import { ActionAuditService } from '../src/copilot/safety/ActionAuditService.ts';
import { IdempotencyManager } from '../src/copilot/safety/IdempotencyManager.ts';
import { ConversationService } from '../src/copilot/conversation/ConversationService.ts';
import { recognizeCopilotIntent } from '../src/copilot/nlu/IntentRecognizer.ts';

// Clean slate
IntelligenceRepository.clearAll();
ConversationService.clear();
ConfirmationManager.clear();
ActionAuditService.clear();
IdempotencyManager.clear();

// 1. Model Registry check
assert.ok(QUANTRA_MODEL_REGISTRY.length >= 3, 'Model registry should list local models');
console.log('PASS: ModelRegistry lists all local AI assets');

// 2. AppEventBus idempotency
const evt1 = AppEventBus.publish({
  type: 'WATER_LOGGED',
  eventId: 'evt_1',
  schemaVersion: 1,
  occurredAt: new Date().toISOString(),
  idempotencyKey: 'water_key_1',
  payload: { liters: 0.5, dailyTotalLiters: 1.5 },
});
const evt1Dup = AppEventBus.publish({
  type: 'WATER_LOGGED',
  eventId: 'evt_1_dup',
  schemaVersion: 1,
  occurredAt: new Date().toISOString(),
  idempotencyKey: 'water_key_1',
  payload: { liters: 0.5, dailyTotalLiters: 1.5 },
});
assert.equal(evt1.accepted, true);
assert.equal(evt1Dup.duplicate, true);
console.log('PASS: AppEventBus enforces idempotency');

// 3. AdaptiveProfileService EWMA + corrections + disable/reset
AdaptiveProfileService.updateNumericBaseline('finance_monthly_spend', 40000);
AdaptiveProfileService.updateNumericBaseline('finance_monthly_spend', 44000);
const param = AdaptiveProfileService.getParameter('finance_monthly_spend');
assert.ok(param && typeof param.value === 'number' && param.sampleCount === 2);
AdaptiveProfileService.recordFoodCorrection('pizza', 'uttapam');
assert.equal(AdaptiveProfileService.getFoodCorrection('pizza'), 'uttapam');
AdaptiveProfileService.setEnabled(false);
const blocked = AdaptiveProfileService.updateNumericBaseline('finance_monthly_spend', 99999);
assert.equal(blocked, null);
AdaptiveProfileService.setEnabled(true);
console.log('PASS: AdaptiveProfileService updates baselines, stores corrections, and respects disable flag');

// 4. RecommendationManager explainability & FeedbackLearningService
const invalidRec = RecommendationManager.upsert({
  id: 'rec_bad',
  dedupKey: 'bad',
  domain: 'finance',
  title: 'Missing evidence',
  reason: 'Should be rejected',
  evidence: [],
  confidence: 0.9,
});
assert.equal(invalidRec, null);

const validRec = RecommendationManager.upsert({
  id: 'rec_good',
  dedupKey: 'good',
  domain: 'finance',
  title: 'Review dining budget',
  reason: 'Dining spend rose 25%',
  evidence: ['Swiggy + Zomato: 4,500 INR'],
  confidence: 0.87,
});
assert.ok(validRec);
RecommendationManager.respond('rec_good', 'accepted');
RecommendationManager.respond('rec_good', 'accepted'); // Should not double-count parameter
const fbParam = AdaptiveProfileService.getParameter('finance_acceptance_rate');
assert.equal(fbParam?.sampleCount, 1);
console.log('PASS: RecommendationManager enforces evidence and prevents double-counting feedback');

// 5. IntelligenceRepository export/hydrate round-trip
const snap = IntelligenceRepository.exportSnapshot();
IntelligenceRepository.clearAll();
assert.equal(RecommendationManager.getActive().length, 0);
IntelligenceRepository.hydrateSnapshot(snap);
assert.equal(AdaptiveProfileService.getFoodCorrection('pizza'), 'uttapam');
console.log('PASS: IntelligenceRepository export/hydrate round-trip works');

// 6. CapabilityRegistry & CapabilityExecutor safety gates
assert.ok(listCapabilities().length >= 12, 'Expected >= 12 registered capabilities');
assert.ok(getCapability('finance.get_summary'));

const unknownExec = await executeCapability({
  capabilityId: 'system.exec_shell',
  rawInput: {},
  conversationId: 'conv_test',
});
assert.equal(unknownExec.ok, false);
assert.equal(unknownExec.status, 'rejected');

const invalidSchemaExec = await executeCapability({
  capabilityId: 'nutrition.log_water',
  rawInput: { waterLiters: -5 },
  conversationId: 'conv_test',
});
assert.equal(invalidSchemaExec.ok, false);
assert.equal(invalidSchemaExec.status, 'failed');

const stagedWrite = await executeCapability({
  capabilityId: 'nutrition.log_water',
  rawInput: { waterLiters: 0.5 },
  conversationId: 'conv_test',
});
assert.equal(stagedWrite.ok, true);
assert.equal(stagedWrite.status, 'awaiting_confirmation');
assert.ok(stagedWrite.pendingProposalId);

// Expired confirmation rejection
const expiredProposal = ConfirmationManager.createProposal({
  conversationId: 'conv_test',
  capabilityId: 'nutrition.log_water',
  module: 'nutrition',
  title: 'Expired',
  summary: '{}',
  validatedInput: { waterLiters: 0.5 },
  ttlMs: -1000,
});
const expiredExec = await executeCapability({
  capabilityId: 'nutrition.log_water',
  rawInput: { waterLiters: 0.5 },
  conversationId: 'conv_test',
  confirmedActionId: expiredProposal.actionId,
});
assert.equal(expiredExec.ok, false);

// Idempotency duplicate block
IdempotencyManager.record({
  key: 'idem_once',
  capabilityId: 'nutrition.log_water',
  actionId: 'act_prev',
  status: 'succeeded',
  createdAt: new Date().toISOString(),
});
const dupExec = await executeCapability({
  capabilityId: 'nutrition.log_water',
  rawInput: { waterLiters: 0.5 },
  conversationId: 'conv_test',
  idempotencyKey: 'idem_once',
  confirmedActionId: stagedWrite.pendingProposalId,
});
assert.equal(dupExec.status, 'duplicate_blocked');
console.log('PASS: CapabilityExecutor enforces Zod validation, confirmation, expiry, and idempotency');

// 7. IntentRecognizer multi-domain & follow-up context
assert.equal(recognizeCopilotIntent('Show my finance summary').capabilityId, 'finance.get_summary');
assert.equal(recognizeCopilotIntent('Spent 450 on Swiggy').capabilityId, 'finance.add_expense');
assert.equal(recognizeCopilotIntent('How many calories today?').capabilityId, 'nutrition.get_summary');
assert.equal(recognizeCopilotIntent('Show my workout plan').capabilityId, 'fitness.get_workout_plan');
assert.equal(recognizeCopilotIntent('List pending tasks').capabilityId, 'productivity.list_tasks');
assert.equal(recognizeCopilotIntent('Show my learning courses').capabilityId, 'learning.get_progress');
assert.equal(recognizeCopilotIntent('Any expiring documents?').capabilityId, 'lifeadmin.get_obligations');
assert.equal(
  recognizeCopilotIntent('Tell me more', { lastModule: 'finance', lastCapabilityId: 'finance.get_intelligence' }).capabilityId,
  'finance.get_intelligence'
);
assert.equal(recognizeCopilotIntent('Tell me a joke about bananas').needsClarification, true);
console.log('PASS: IntentRecognizer resolves all 7 modules, follow-ups, and out-of-scope queries');

import { getCapability, CapabilityContext } from './CapabilityRegistry';
import { IdempotencyManager } from '../safety/IdempotencyManager';
import { ActionAuditService } from '../safety/ActionAuditService';
import { ConfirmationManager } from '../safety/ConfirmationManager';
import { AppEventBus } from '@/intelligence/events/AppEventBus';

export interface CapabilityExecutionResult<T = any> {
  ok: boolean;
  capabilityId: string;
  actionId: string;
  status: 'succeeded' | 'failed' | 'awaiting_confirmation' | 'duplicate_blocked' | 'rejected';
  data?: T;
  error?: string;
  pendingProposalId?: string;
}

export async function executeCapability(params: {
  capabilityId: string;
  rawInput: unknown;
  conversationId: string;
  idempotencyKey?: string;
  confirmedActionId?: string;
}): Promise<CapabilityExecutionResult> {
  const cap = getCapability(params.capabilityId);
  const actionId = params.confirmedActionId || `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  if (!cap) {
    ActionAuditService.log({
      actionId,
      capabilityId: params.capabilityId,
      module: 'unknown',
      permission: 'read',
      status: 'rejected',
      inputSnapshot: {},
      resultSummary: 'Unknown capability ID rejected',
      executedAt: new Date().toISOString(),
    });
    return {
      ok: false,
      capabilityId: params.capabilityId,
      actionId,
      status: 'rejected',
      error: `Unknown capability "${params.capabilityId}".`,
    };
  }

  // 1. Strict runtime Zod validation
  const parsed = cap.schema.safeParse(params.rawInput ?? {});
  if (!parsed.success) {
    const errMsg = parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
    ActionAuditService.log({
      actionId,
      capabilityId: cap.id,
      module: cap.module,
      permission: cap.permission,
      status: 'rejected',
      inputSnapshot: typeof params.rawInput === 'object' && params.rawInput !== null ? (params.rawInput as Record<string, unknown>) : {},
      resultSummary: `Validation failed: ${errMsg}`,
      executedAt: new Date().toISOString(),
    });
    return {
      ok: false,
      capabilityId: cap.id,
      actionId,
      status: 'failed',
      error: `Validation error: ${errMsg}`,
    };
  }

  const validatedInput = parsed.data as Record<string, unknown>;

  // 2. Idempotency check (prevents duplicate writes on retries / double taps)
  if (params.idempotencyKey && IdempotencyManager.has(params.idempotencyKey)) {
    return {
      ok: false,
      capabilityId: cap.id,
      actionId,
      status: 'duplicate_blocked',
      error: 'This action was already executed (duplicate blocked).',
    };
  }

  // 3. Confirmation enforcement at execution time
  if (cap.requiresConfirmation && !params.confirmedActionId) {
    const proposal = ConfirmationManager.createProposal({
      conversationId: params.conversationId,
      capabilityId: cap.id,
      module: cap.module,
      title: cap.description,
      summary: JSON.stringify(validatedInput),
      validatedInput,
    });
    return {
      ok: true,
      capabilityId: cap.id,
      actionId: proposal.actionId,
      status: 'awaiting_confirmation',
      pendingProposalId: proposal.actionId,
    };
  }

  if (params.confirmedActionId) {
    const existing = ConfirmationManager.getProposal(params.confirmedActionId);
    if (existing) {
      if (existing.status === 'expired') {
        return {
          ok: false,
          capabilityId: cap.id,
          actionId,
          status: 'failed',
          error: 'Confirmation expired. Please re-request the action.',
        };
      }
      if (existing.conversationId !== params.conversationId || existing.capabilityId !== cap.id) {
        return {
          ok: false,
          capabilityId: cap.id,
          actionId,
          status: 'rejected',
          error: 'Confirmation does not match this conversation or capability.',
        };
      }
      ConfirmationManager.markStatus(existing.actionId, 'executing');
    }
  }

  // 4. Execute typed capability
  const ctx: CapabilityContext = {
    conversationId: params.conversationId,
    actionId,
    idempotencyKey: params.idempotencyKey,
  };

  try {
    const output = await cap.execute(validatedInput, ctx);

    if (params.confirmedActionId) {
      ConfirmationManager.markStatus(params.confirmedActionId, 'succeeded');
    }
    if (params.idempotencyKey) {
      IdempotencyManager.record({
        key: params.idempotencyKey,
        capabilityId: cap.id,
        actionId,
        status: 'succeeded',
        createdAt: new Date().toISOString(),
      });
    }

    ActionAuditService.log({
      actionId,
      capabilityId: cap.id,
      module: cap.module,
      permission: cap.permission,
      status: 'succeeded',
      idempotencyKey: params.idempotencyKey,
      inputSnapshot: validatedInput,
      resultSummary: 'Executed successfully',
      executedAt: new Date().toISOString(),
    });

    if (cap.permission !== 'read') {
      AppEventBus.publish({
        type: 'COPILOT_ACTION_EXECUTED',
        eventId: `evt_exec_${actionId}`,
        schemaVersion: 1,
        occurredAt: new Date().toISOString(),
        idempotencyKey: params.idempotencyKey || actionId,
        payload: {
          actionId,
          capabilityId: cap.id,
          module: cap.module,
          status: 'succeeded',
        },
      });
    }

    return {
      ok: true,
      capabilityId: cap.id,
      actionId,
      status: 'succeeded',
      data: output,
    };
  } catch (err: any) {
    if (params.confirmedActionId) {
      ConfirmationManager.markStatus(params.confirmedActionId, 'failed');
    }
    const errMsg = err?.message || 'Capability execution failed';
    ActionAuditService.log({
      actionId,
      capabilityId: cap.id,
      module: cap.module,
      permission: cap.permission,
      status: 'failed',
      idempotencyKey: params.idempotencyKey,
      inputSnapshot: validatedInput,
      resultSummary: errMsg,
      executedAt: new Date().toISOString(),
    });
    return {
      ok: false,
      capabilityId: cap.id,
      actionId,
      status: 'failed',
      error: errMsg,
    };
  }
}

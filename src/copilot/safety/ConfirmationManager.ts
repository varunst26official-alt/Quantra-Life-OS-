export type CopilotActionStatus =
  | 'proposed'
  | 'awaiting_confirmation'
  | 'executing'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'expired';

export interface PendingConfirmationProposal {
  actionId: string;
  conversationId: string;
  capabilityId: string;
  module: string;
  title: string;
  summary: string;
  validatedInput: Record<string, unknown>;
  idempotencyKey: string;
  status: CopilotActionStatus;
  createdAt: string;
  expiresAt: string;
}

const DEFAULT_TTL_MS = 10 * 60 * 1000; // 10 minutes

class ConfirmationManagerImpl {
  private pending = new Map<string, PendingConfirmationProposal>();

  createProposal(params: {
    conversationId: string;
    capabilityId: string;
    module: string;
    title: string;
    summary: string;
    validatedInput: Record<string, unknown>;
    ttlMs?: number;
  }): PendingConfirmationProposal {
    const now = Date.now();
    const actionId = `cact_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const proposal: PendingConfirmationProposal = {
      actionId,
      conversationId: params.conversationId,
      capabilityId: params.capabilityId,
      module: params.module,
      title: params.title,
      summary: params.summary,
      validatedInput: params.validatedInput,
      idempotencyKey: `idem_${params.capabilityId}_${actionId}`,
      status: 'awaiting_confirmation',
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + (params.ttlMs ?? DEFAULT_TTL_MS)).toISOString(),
    };
    this.pending.set(actionId, proposal);
    return proposal;
  }

  getProposal(actionId: string): PendingConfirmationProposal | undefined {
    const p = this.pending.get(actionId);
    if (!p) return undefined;
    if (p.status === 'awaiting_confirmation' && Date.now() > new Date(p.expiresAt).getTime()) {
      p.status = 'expired';
      this.pending.set(actionId, p);
    }
    return p;
  }

  getLatestAwaitingForConversation(conversationId: string): PendingConfirmationProposal | undefined {
    const list = Array.from(this.pending.values())
      .filter((p) => p.conversationId === conversationId && p.status === 'awaiting_confirmation')
      .reverse();
    for (const item of list) {
      const checked = this.getProposal(item.actionId);
      if (checked && checked.status === 'awaiting_confirmation') {
        return checked;
      }
    }
    return undefined;
  }

  markStatus(actionId: string, status: CopilotActionStatus): void {
    const p = this.pending.get(actionId);
    if (!p) return;
    p.status = status;
    this.pending.set(actionId, p);
  }

  exportState(): PendingConfirmationProposal[] {
    return Array.from(this.pending.values()).slice(-100);
  }

  hydrateState(saved?: PendingConfirmationProposal[]): void {
    this.pending.clear();
    if (!Array.isArray(saved)) return;
    for (const p of saved) {
      this.pending.set(p.actionId, p);
    }
  }

  clear(): void {
    this.pending.clear();
  }
}

export const ConfirmationManager = new ConfirmationManagerImpl();

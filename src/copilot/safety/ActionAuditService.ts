export interface CapabilityAuditEntry {
  actionId: string;
  capabilityId: string;
  module: string;
  permission: 'read' | 'write' | 'destructive';
  status: 'succeeded' | 'failed' | 'rejected';
  idempotencyKey?: string;
  inputSnapshot: Record<string, unknown>;
  resultSummary: string;
  executedAt: string;
}

const MAX_AUDIT_ENTRIES = 300;

class ActionAuditServiceImpl {
  private entries: CapabilityAuditEntry[] = [];

  log(entry: CapabilityAuditEntry): void {
    this.entries.push(entry);
    if (this.entries.length > MAX_AUDIT_ENTRIES) {
      this.entries.shift();
    }
  }

  getHistory(limit = 50): CapabilityAuditEntry[] {
    return this.entries.slice(-limit);
  }

  exportState(): CapabilityAuditEntry[] {
    return [...this.entries];
  }

  hydrateState(saved?: CapabilityAuditEntry[]): void {
    this.entries = Array.isArray(saved) ? saved.slice(-MAX_AUDIT_ENTRIES) : [];
  }

  clear(): void {
    this.entries = [];
  }
}

export const ActionAuditService = new ActionAuditServiceImpl();

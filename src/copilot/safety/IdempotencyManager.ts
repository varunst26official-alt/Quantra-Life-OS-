export interface IdempotencyRecord {
  key: string;
  capabilityId: string;
  actionId: string;
  status: 'succeeded' | 'failed';
  createdAt: string;
}

const MAX_RECORDS = 300;

class IdempotencyManagerImpl {
  private records = new Map<string, IdempotencyRecord>();

  has(key: string): boolean {
    return this.records.has(key);
  }

  get(key: string): IdempotencyRecord | undefined {
    return this.records.get(key);
  }

  record(entry: IdempotencyRecord): void {
    if (this.records.size >= MAX_RECORDS) {
      const oldestKey = this.records.keys().next().value;
      if (oldestKey) this.records.delete(oldestKey);
    }
    this.records.set(entry.key, entry);
  }

  exportState(): IdempotencyRecord[] {
    return Array.from(this.records.values());
  }

  hydrateState(saved?: IdempotencyRecord[]): void {
    this.records.clear();
    if (!Array.isArray(saved)) return;
    for (const r of saved.slice(-MAX_RECORDS)) {
      this.records.set(r.key, r);
    }
  }

  clear(): void {
    this.records.clear();
  }
}

export const IdempotencyManager = new IdempotencyManagerImpl();

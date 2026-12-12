import { QuantraEvent } from './EventDefinitions';

export type EventSubscriber = (event: QuantraEvent) => void;

const MAX_PROCESSED_KEYS = 500;
const MAX_RECENT_EVENTS = 200;

class AppEventBusImpl {
  private subscribers = new Set<EventSubscriber>();
  private processedKeys: string[] = [];
  private processedKeySet = new Set<string>();
  private recentEvents: QuantraEvent[] = [];

  subscribe(listener: EventSubscriber): () => void {
    this.subscribers.add(listener);
    return () => {
      this.subscribers.delete(listener);
    };
  }

  publish(event: QuantraEvent): { accepted: boolean; duplicate: boolean } {
    const dedupKey = event.idempotencyKey || event.eventId;
    if (this.processedKeySet.has(dedupKey)) {
      return { accepted: false, duplicate: true };
    }

    this.processedKeySet.add(dedupKey);
    this.processedKeys.push(dedupKey);
    if (this.processedKeys.length > MAX_PROCESSED_KEYS) {
      const removed = this.processedKeys.shift();
      if (removed) this.processedKeySet.delete(removed);
    }

    this.recentEvents.push(event);
    if (this.recentEvents.length > MAX_RECENT_EVENTS) {
      this.recentEvents.shift();
    }

    for (const listener of this.subscribers) {
      try {
        listener(event);
      } catch (err) {
        console.warn('[AppEventBus] Subscriber error:', err);
      }
    }

    return { accepted: true, duplicate: false };
  }

  getRecentEvents(limit = 50): QuantraEvent[] {
    return this.recentEvents.slice(-limit);
  }

  exportState(): { processedKeys: string[]; recentEvents: QuantraEvent[] } {
    return {
      processedKeys: [...this.processedKeys],
      recentEvents: [...this.recentEvents],
    };
  }

  hydrateState(state?: { processedKeys?: string[]; recentEvents?: QuantraEvent[] }): void {
    this.processedKeys = [];
    this.processedKeySet.clear();
    this.recentEvents = [];

    if (!state) return;
    if (Array.isArray(state.processedKeys)) {
      for (const k of state.processedKeys.slice(-MAX_PROCESSED_KEYS)) {
        this.processedKeys.push(k);
        this.processedKeySet.add(k);
      }
    }
    if (Array.isArray(state.recentEvents)) {
      this.recentEvents = state.recentEvents.slice(-MAX_RECENT_EVENTS);
    }
  }

  clear(): void {
    this.processedKeys = [];
    this.processedKeySet.clear();
    this.recentEvents = [];
  }
}

export const AppEventBus = new AppEventBusImpl();

export type SystemEvent = {
  id: string;
  type: string;
  source?: string;
  timestamp: number;
  payload?: unknown;
};

export type EventHandler = (event: SystemEvent) => void | Promise<void>;

export class EventBus {
  private handlers = new Map<string, EventHandler[]>();
  private history: SystemEvent[] = [];
  private readonly maxHistory: number;

  constructor(maxHistory = 500) {
    if (!Number.isSafeInteger(maxHistory) || maxHistory < 0) {
      throw new Error("maxHistory must be a non-negative safe integer");
    }
    this.maxHistory = maxHistory;
  }

  on(type: string, handler: EventHandler) {
    const existing = this.handlers.get(type) ?? [];
    this.handlers.set(type, [...existing, handler]);
  }

  off(type: string, handler: EventHandler) {
    const existing = this.handlers.get(type) ?? [];
    this.handlers.set(type, existing.filter((h) => h !== handler));
  }

  async emit(type: string, payload?: unknown, source?: string) {
    const event: SystemEvent = {
      id: crypto.randomUUID(),
      type,
      source,
      timestamp: Date.now(),
      payload,
    };

    // Handlers receive the event; retained history stores metadata only to avoid
    // retaining prompts, provider responses, or other sensitive payloads.
    this.history.push({
      id: event.id,
      type: event.type,
      source: event.source,
      timestamp: event.timestamp,
    });
    if (this.history.length > this.maxHistory) {
      this.history.splice(0, this.history.length - this.maxHistory);
    }

    const handlers = this.handlers.get(type) ?? [];
    await Promise.all(handlers.map((handler) => handler(event)));

    return event;
  }

  getHistory(type?: string): SystemEvent[] {
    const entries = type ? this.history.filter((event) => event.type === type) : this.history;
    return entries.map((event) => ({ ...event }));
  }

  clear() {
    this.history = [];
  }
}

export const eventBus = new EventBus();

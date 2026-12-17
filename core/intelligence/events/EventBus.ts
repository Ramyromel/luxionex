export type CognitiveEvent = {
  id: string;
  type: string;
  timestamp: number;
  payload?: unknown;
};

const MAX_EVENTS = 500;

export class EventBus {
  private events: CognitiveEvent[] = [];

  emit(event: CognitiveEvent) {
    this.events.push({
      id: event.id,
      type: event.type,
      timestamp: event.timestamp,
    });
    if (this.events.length > MAX_EVENTS) {
      this.events.splice(0, this.events.length - MAX_EVENTS);
    }
  }

  all(): CognitiveEvent[] {
    return this.events.map((event) => ({ ...event }));
  }

  clear() {
    this.events = [];
  }
}

export const eventBus = new EventBus();

export type TraceEvent = {
  id: string;
  type: string;
  payload?: unknown;
  stage: "request" | "decision" | "execution" | "error";
  timestamp: number;
  meta?: Record<string, unknown>;
};

export class TraceLogger {
  private traces: TraceEvent[] = [];

  start(type: string, payload?: unknown): string {
    const id = crypto.randomUUID();
    const event: TraceEvent = {
      id,
      type,
      payload,
      stage: "request",
      timestamp: Date.now(),
    };
    this.traces.push(event);
    return id;
  }

  update(id: string, stage: TraceEvent["stage"], meta?: Record<string, unknown>): void {
    this.traces.push({
      id,
      type: "trace-update",
      stage,
      timestamp: Date.now(),
      meta,
    });
  }

  getAll(): TraceEvent[] {
    return [...this.traces];
  }
}

export const traceLogger = new TraceLogger();

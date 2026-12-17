export type TraceEvent = {
  id: string;
  type: string;
  stage: "request" | "decision" | "execution" | "error";
  timestamp: number;
};

const MAX_TRACE_EVENTS = 500;

export class TraceLogger {
  private traces: TraceEvent[] = [];

  start(type: string, _payload?: unknown) {
    void _payload;
    const id = crypto.randomUUID();
    this.push({
      id,
      type,
      stage: "request",
      timestamp: Date.now(),
    });
    return id;
  }

  update(id: string, stage: TraceEvent["stage"], _meta?: unknown) {
    void _meta;
    this.push({
      id,
      type: "trace-update",
      stage,
      timestamp: Date.now(),
    });
  }

  private push(event: TraceEvent) {
    this.traces.push(event);
    if (this.traces.length > MAX_TRACE_EVENTS) {
      this.traces.splice(0, this.traces.length - MAX_TRACE_EVENTS);
    }
  }

  getAll(): TraceEvent[] {
    return this.traces.map((event) => ({ ...event }));
  }

  clear() {
    this.traces = [];
  }
}

export const traceLogger = new TraceLogger();

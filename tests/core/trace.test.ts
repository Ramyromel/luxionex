import { describe, expect, it } from "vitest";
import { TraceLogger } from "@/core/telemetry/trace";

describe("TraceLogger", () => {
  it("does not retain request payloads or arbitrary metadata", () => {
    const trace = new TraceLogger();
    const id = trace.start("agent.request", { prompt: "private", token: "secret" });
    trace.update(id, "execution", { authorization: "Bearer secret" });

    expect(trace.getAll()).toHaveLength(2);
    expect(trace.getAll()[0]).not.toHaveProperty("payload");
    expect(trace.getAll()[1]).not.toHaveProperty("meta");
  });

  it("caps retained trace events", () => {
    const trace = new TraceLogger();
    for (let i = 0; i < 510; i += 1) trace.start("event");
    expect(trace.getAll()).toHaveLength(500);
  });
});

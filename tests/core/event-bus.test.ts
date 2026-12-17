import { describe, expect, it } from "vitest";
import { EventBus } from "@/core/events/EventBus";

describe("EventBus retained history", () => {
  it("delivers payloads to handlers but does not retain them in history", async () => {
    const bus = new EventBus();
    const payload = { prompt: "private prompt", apiKey: "secret-value" };
    let delivered: unknown;
    bus.on("agent.request", (event) => { delivered = event.payload; });

    await bus.emit("agent.request", payload, "test");

    expect(delivered).toEqual(payload);
    expect(bus.getHistory()).toMatchObject([{ type: "agent.request", source: "test" }]);
    expect(bus.getHistory()[0]).not.toHaveProperty("payload");
  });

  it("keeps a bounded history", async () => {
    const bus = new EventBus(2);
    await bus.emit("one");
    await bus.emit("two");
    await bus.emit("three");
    expect(bus.getHistory().map((event) => event.type)).toEqual(["two", "three"]);
  });
});

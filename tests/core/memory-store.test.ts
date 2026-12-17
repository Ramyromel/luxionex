import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/core/memory/store";

describe("MemoryStore", () => {
  it("stores prototype-like keys as ordinary data", () => {
    const store = new MemoryStore();
    store.set("__proto__", "safe");
    expect(store.get("__proto__")).toBe("safe");
    expect(Object.getPrototypeOf(store.snapshot())).toBe(null);
  });

  it("rejects invalid keys and TTL values", () => {
    const store = new MemoryStore();
    expect(() => store.set("", 1)).toThrow();
    expect(() => store.set("valid", 1, -1)).toThrow();
    expect(() => store.set("valid", 1, Number.POSITIVE_INFINITY)).toThrow();
  });
});

import { describe, expect, it } from "vitest";
import { decisionEngine } from "@/core/engine/DecisionEngine";

describe("decisionEngine", () => {
  it("allows only the explicitly listed read route", () => {
    expect(decisionEngine.decide({ type: "github.repo" })).toEqual({
      allowed: true,
      stage: "route",
      route: "github.repo",
    });
  });

  it("denies mutations regardless of caller-supplied flags", () => {
    expect(decisionEngine.decide({
      type: "github.createIssue",
      approved: true,
      authorized: true,
    })).toMatchObject({ allowed: false });
  });

  it.each(["unknown", "constructor", "__proto__", "toString", "github.deleteRepo"])(
    "denies unlisted route %s",
    (type) => {
      expect(decisionEngine.decide({ type })).toMatchObject({ allowed: false });
    },
  );

  it("rejects malformed and inherited request objects", () => {
    expect(decisionEngine.decide(null)).toMatchObject({ allowed: false });
    expect(decisionEngine.decide([])).toMatchObject({ allowed: false });
    expect(decisionEngine.decide(Object.create({ type: "github.repo" }))).toMatchObject({
      allowed: false,
    });
  });
});

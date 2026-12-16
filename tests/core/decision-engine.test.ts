import { describe, expect, it } from "vitest";
import { decisionEngine } from "@/core/engine/DecisionEngine";

describe("agent DecisionEngine", () => {
  it("denies non-object and missing-type requests", () => {
    expect(decisionEngine.decide(null).allowed).toBe(false);
    expect(decisionEngine.decide({}).allowed).toBe(false);
    expect(decisionEngine.decide({ type: 7 }).allowed).toBe(false);
  });

  it("allows only the explicitly supported GitHub routes", () => {
    expect(decisionEngine.decide({ type: "github.repo" })).toMatchObject({
      allowed: true,
      route: "github.repo",
    });
    expect(decisionEngine.decide({
      type: "github.createIssue",
      payload: { title: "  Security report  ", body: "Details" },
    })).toMatchObject({
      allowed: true,
      route: "github.createIssue",
      payload: { title: "Security report", body: "Details" },
    });
  });

  it("rejects arbitrary routes and payload fields that fail validation", () => {
    for (const type of ["admin.execute", "binance.withdraw", "github.deleteRepo", "openai.chat"]) {
      expect(decisionEngine.decide({ type }).allowed).toBe(false);
    }
    expect(decisionEngine.decide({
      type: "github.createIssue",
      payload: { title: 123 },
    }).allowed).toBe(false);
    expect(decisionEngine.decide({
      type: "github.createIssue",
      payload: { title: " " },
    }).allowed).toBe(false);
    expect(decisionEngine.decide({
      type: "github.createIssue",
      payload: { title: "x".repeat(257) },
    }).allowed).toBe(false);
    expect(decisionEngine.decide({
      type: "github.createIssue",
      payload: { title: "valid", body: 123 },
    }).allowed).toBe(false);
  });

  it("does not accept payloads for repository reads", () => {
    expect(decisionEngine.decide({
      type: "github.repo",
      payload: { owner: "attacker" },
    }).allowed).toBe(false);
  });
});

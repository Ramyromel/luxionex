import { describe, expect, it } from "vitest";
import {
  ACTION_REGISTRY,
  getApiActionDefinition,
} from "@/core/governance/ActionRegistry";
import { policyEngine } from "@/core/governance/PolicyEngine";
import {
  evaluateMutationGate,
  MUTATION_EXECUTION_ENABLED,
} from "@/core/governance/MutationGate";
import type { ActionDefinition } from "@/core/governance/ActionRegistry";

describe("canonical action governance contract", () => {
  it("uses a single registry and exposes only explicitly API-approved actions", () => {
    expect(ACTION_REGISTRY.length).toBeGreaterThan(0);
    expect(ACTION_REGISTRY.filter((action) => action.apiExposed).map((action) => action.id))
      .toEqual(["github.repo"]);
    expect(getApiActionDefinition("github.issues")).toBeUndefined();
    expect(getApiActionDefinition("github.repo")?.id).toBe("github.repo");
  });

  it("fails closed for unregistered and disabled actions", () => {
    expect(policyEngine.evaluate({ connector: "github", action: "deleteRepo" }))
      .toMatchObject({ allow: false, reason: "ACTION_NOT_REGISTERED" });
    expect(policyEngine.evaluate({
      connector: "binance",
      action: "ticker",
      payload: { symbol: "BTCUSDT" },
    })).toMatchObject({ allow: false, reason: "ACTION_DISABLED" });
  });

  it("validates payloads from the canonical policy engine", () => {
    expect(policyEngine.evaluate({ connector: "github", action: "repo" }).allow).toBe(true);
    expect(policyEngine.evaluate({
      connector: "github",
      action: "repo",
      payload: { owner: "attacker" },
    })).toMatchObject({ allow: false, reason: "PAYLOAD_NOT_ALLOWED" });
    expect(policyEngine.evaluate({
      connector: "openai",
      action: "chat",
      payload: { message: "" },
    })).toMatchObject({ allow: false, reason: "INVALID_PAYLOAD" });
  });

  it("keeps every mutating capability blocked by the immutable release gate", () => {
    expect(MUTATION_EXECUTION_ENABLED).toBe(false);
    expect(policyEngine.evaluate({
      connector: "github",
      action: "createIssue",
      payload: { title: "test" },
    })).toMatchObject({
      allow: false,
      reason: "MUTATING_EXECUTION_DISABLED",
    });
  });

  it("validates a mutating action payload during governance preflight without opening execution", () => {
    expect(policyEngine.evaluateForGovernance({
      connector: "github",
      action: "createIssue",
      payload: { title: "valid", body: "description" },
    })).toMatchObject({ allow: true, action: { id: "github.createIssue" } });
    expect(policyEngine.evaluateForGovernance({
      connector: "github",
      action: "createIssue",
      payload: { title: "", unexpected: true },
    })).toMatchObject({ allow: false, reason: "INVALID_PAYLOAD" });
    expect(policyEngine.evaluate({
      connector: "github",
      action: "createIssue",
      payload: { title: "valid" },
    })).toMatchObject({ allow: false, reason: "MUTATING_EXECUTION_DISABLED" });
  });

  it("cannot pass a mutating action even when caller claims all gates passed", () => {
    const mutation: ActionDefinition = {
      id: "github.createIssue",
      connector: "github",
      action: "createIssue",
      enabled: true,
      apiExposed: false,
      executionMode: "mutating",
      requiresIdentity: true,
      requiresApproval: true,
      requiresDurableEvidence: true,
      controlIds: ["LUX-CTRL-ACT-006"],
    };

    expect(evaluateMutationGate(mutation, {
      verifiedIdentity: true,
      validApproval: true,
      durableEvidenceAvailable: true,
    })).toMatchObject({
      allowed: false,
      stage: "execution",
      reason: "MUTATING_EXECUTION_DISABLED",
    });
  });
});

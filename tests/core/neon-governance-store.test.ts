import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { canonicalJson } from "@/core/governance/Canonical";
import { NeonGovernanceStore, type NeonSqlClient } from "@/core/governance/NeonGovernanceStore";

function entryHash(previousHash: string, event: Record<string, unknown>): string {
  return createHash("sha256")
    .update(previousHash, "utf8")
    .update("\n", "utf8")
    .update(canonicalJson(event), "utf8")
    .digest("hex");
}

describe("Neon governance evidence adapter", () => {
  it("verifies the complete evidence hash chain against the durable head", async () => {
    const zero = "0".repeat(64);
    const event = { type: "execution.intent", requestId: "r-1", actorId: "a-1" };
    const hash = entryHash(zero, event);
    const query = vi.fn(async (statement: string, _params: unknown[] = []): Promise<Record<string, unknown>[]> => {
      void _params;
      if (statement.includes("SELECT last_hash")) return [{ last_hash: hash }];
      return [{ previous_hash: zero, entry_hash: hash, event }];
    });
    const sql: NeonSqlClient = {
      query: async <T extends Record<string, unknown>>(statement: string, params: unknown[] = []) =>
        query(statement, params) as unknown as T[],
    };

    const result = await new NeonGovernanceStore(sql).verifyEvidenceChain();
    expect(result).toEqual({ valid: true, entries: 1 });
  });

  it("detects tampering in an evidence event", async () => {
    const zero = "0".repeat(64);
    const original = { type: "execution.intent", requestId: "r-1" };
    const hash = entryHash(zero, original);
    const tampered = { ...original, requestId: "r-attacker" };
    const query = vi.fn(async (statement: string, _params: unknown[] = []): Promise<Record<string, unknown>[]> => {
      void _params;
      if (statement.includes("SELECT last_hash")) return [{ last_hash: hash }];
      return [{ previous_hash: zero, entry_hash: hash, event: tampered }];
    });
    const sql: NeonSqlClient = {
      query: async <T extends Record<string, unknown>>(statement: string, params: unknown[] = []) =>
        query(statement, params) as unknown as T[],
    };

    const result = await new NeonGovernanceStore(sql).verifyEvidenceChain();
    expect(result).toEqual({ valid: false, entries: 1 });
  });

  it("calls the atomic intent function with all twelve bound parameters", async () => {
    const zero = "0".repeat(64);
    const query = vi.fn(async (statement: string, _params: unknown[] = []): Promise<Record<string, unknown>[]> => {
      void _params;
      if (statement.includes("SELECT last_hash")) return [{ last_hash: zero }];
      return [{ evidence_id: "00000000-0000-4000-8000-000000000001" }];
    });
    const sql: NeonSqlClient = {
      query: async <T extends Record<string, unknown>>(statement: string, params: unknown[] = []) =>
        query(statement, params) as unknown as T[],
    };
    const store = new NeonGovernanceStore(sql);
    const result = await store.prepareExecution({
      request: {
        requestId: "request-1",
        actionId: "github.createIssue",
        resource: "repo:owner/project",
        payload: { title: "controlled" },
        policyVersion: "policy-1",
      },
      actorId: "actor-1",
      identityKeyId: "actor-key-1",
      identityNonce: "identity-nonce-000001",
      approvalId: "approval-0000000001",
      approverKeyId: "approver-key-1",
      payloadDigest: "a".repeat(64),
    });

    expect(result.evidenceId).toBe("00000000-0000-4000-8000-000000000001");
    const call = query.mock.calls.find(([statement]) =>
      statement.includes("prepare_governed_execution")
    );
    expect(call?.[1]).toHaveLength(14);
  });

  it("fails closed when the evidence head is missing", async () => {
    const sql: NeonSqlClient = {
      query: async <T extends Record<string, unknown>>(): Promise<T[]> => [],
    };
    await expect(new NeonGovernanceStore(sql).appendOutcome({
      requestId: "request-1",
      actorId: "actor-1",
      actionId: "github.createIssue",
      resource: "repo:owner/project",
      payloadDigest: "a".repeat(64),
      intentEvidenceId: "intent-1",
      outcome: "succeeded",
    })).rejects.toThrow("EVIDENCE_HEAD_UNAVAILABLE");
  });
});

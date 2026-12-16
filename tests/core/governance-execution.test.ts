import { describe, expect, it, vi } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { canonicalJson, sha256 } from "@/core/governance/Canonical";
import { IdentityVerifier } from "@/core/governance/IdentityVerifier";
import { ApprovalVerifier } from "@/core/governance/ApprovalVerifier";
import { GovernanceCoordinator } from "@/core/governance/GovernanceCoordinator";
import { ConnectorManager } from "@/core/manager/ConnectorManager";
import type {
  ActorRecord,
  ApprovalRecord,
  GovernanceRequest,
  GovernanceStore,
  IdentityProof,
} from "@/core/governance/GovernanceTypes";
import type { Connector } from "@/core/interfaces/connector";

const request: GovernanceRequest = {
  requestId: "request-2026-001",
  actionId: "github.createIssue",
  resource: "repo:owner/project",
  payload: { title: "Controlled change", body: "Test payload" },
  policyVersion: "policy-1",
};

function signed<T extends Record<string, unknown>>(
  body: T,
  privateKey: ReturnType<typeof generateKeyPairSync>["privateKey"]
): string {
  return sign(null, Buffer.from(canonicalJson(body)), privateKey).toString("base64");
}

function harness() {
  const actorKeys = generateKeyPairSync("ed25519");
  const approverKeys = generateKeyPairSync("ed25519");
  const actor: ActorRecord = {
    actorId: "actor-001",
    keyId: "actor-key-1",
    publicKeyPem: actorKeys.publicKey.export({ type: "spki", format: "pem" }).toString(),
    status: "active",
    roles: ["operator"],
    scopes: ["github.createIssue"],
  };
  const approver: ActorRecord = {
    actorId: "approver-001",
    keyId: "approver-key-1",
    publicKeyPem: approverKeys.publicKey.export({ type: "spki", format: "pem" }).toString(),
    status: "active",
    roles: ["approver"],
    scopes: ["github.createIssue"],
  };
  const payloadDigest = sha256(canonicalJson(request.payload));
  const identityBody = {
    actorId: actor.actorId,
    keyId: actor.keyId,
    requestId: request.requestId,
    actionId: request.actionId,
    resource: request.resource,
    payloadDigest,
    issuedAt: Date.now(),
    nonce: "identity-nonce-000001",
  };
  const identity: IdentityProof = {
    ...identityBody,
    signature: signed(identityBody, actorKeys.privateKey),
  };
  const approvalBody = {
    approvalId: "approval-0000000001",
    approverActorId: approver.actorId,
    approverKeyId: approver.keyId,
    requestId: request.requestId,
    actionId: request.actionId,
    resource: request.resource,
    payloadDigest,
    policyVersion: request.policyVersion,
    nonce: "approval-nonce-000001",
    expiresAt: Date.now() + 60_000,
  };
  const approval: ApprovalRecord = {
    ...approvalBody,
    signature: signed(approvalBody, approverKeys.privateKey),
    consumedAt: null,
  };
  const actors = new Map([[actor.actorId, actor], [approver.actorId, approver]]);
  const store: GovernanceStore = {
    getActor: vi.fn(async (id) => actors.get(id) ?? null),
    getApproval: vi.fn(async (id) => id === approval.approvalId ? approval : null),
    prepareExecution: vi.fn(async () => ({ evidenceId: "evidence-intent-1" })),
    appendOutcome: vi.fn(async () => ({ evidenceId: "evidence-outcome-1" })),
  };
  return {
    actor,
    approver,
    identity,
    approval,
    store,
    payloadDigest,
    actorKeys,
    approverKeys,
    actors,
  };
}

describe("governed execution identity and approval chain", () => {
  it("verifies an Ed25519 actor proof bound to the exact request and payload", async () => {
    const h = harness();
    const result = await new IdentityVerifier(h.store).verify(
      h.identity,
      request,
      h.payloadDigest
    );
    expect(result.actor.actorId).toBe(h.actor.actorId);
    expect(result.nonce).toBe(h.identity.nonce);
  });

  it("rejects a revoked actor before authorization can continue", async () => {
    const h = harness();
    h.actors.set(h.actor.actorId, { ...h.actor, status: "revoked" });
    await expect(new IdentityVerifier(h.store).verify(
      h.identity, request, h.payloadDigest
    )).rejects.toThrow("IDENTITY_NOT_ACTIVE");
  });

  it("rejects an identity signature for a different payload", async () => {
    const h = harness();
    await expect(new IdentityVerifier(h.store).verify(
      h.identity, request, "0".repeat(64)
    )).rejects.toThrow("IDENTITY_CONTEXT_MISMATCH");
  });

  it("rejects an identity proof signed by a rotated key", async () => {
    const h = harness();
    h.actors.set(h.actor.actorId, { ...h.actor, keyId: "actor-key-rotated" });
    await expect(new IdentityVerifier(h.store).verify(
      h.identity, request, h.payloadDigest
    )).rejects.toThrow("IDENTITY_KEY_MISMATCH");
  });

  it("rejects an identity proof with an invalid signature", async () => {
    const h = harness();
    await expect(new IdentityVerifier(h.store).verify(
      { ...h.identity, signature: Buffer.from("invalid").toString("base64") },
      request,
      h.payloadDigest
    )).rejects.toThrow("IDENTITY_SIGNATURE_INVALID");
  });

  it("rejects an expired identity proof", async () => {
    const h = harness();
    const old = { ...h.identity, issuedAt: Date.now() - 120_000 };
    await expect(new IdentityVerifier(h.store).verify(
      old, request, h.payloadDigest
    )).rejects.toThrow("IDENTITY_PROOF_EXPIRED");
  });

  it("verifies an approver signature bound to action, resource, payload and policy", async () => {
    const h = harness();
    const result = await new ApprovalVerifier(h.store).verify(
      h.approval.approvalId, request, h.payloadDigest
    );
    expect(result.approver.actorId).toBe(h.approver.actorId);
  });

  it("rejects an approval for a different payload or policy version", async () => {
    const h = harness();
    await expect(new ApprovalVerifier(h.store).verify(
      h.approval.approvalId,
      { ...request, policyVersion: "policy-2" },
      h.payloadDigest
    )).rejects.toThrow("APPROVAL_CONTEXT_MISMATCH");
  });

  it("rejects an approval whose signer key has rotated", async () => {
    const h = harness();
    h.actors.set(h.approver.actorId, { ...h.approver, keyId: "approver-key-rotated" });
    await expect(new ApprovalVerifier(h.store).verify(
      h.approval.approvalId, request, h.payloadDigest
    )).rejects.toThrow("APPROVER_KEY_MISMATCH");
  });

  it("rejects an expired approval", async () => {
    const h = harness();
    h.store.getApproval = vi.fn(async () => ({ ...h.approval, expiresAt: Date.now() - 1 }));
    await expect(new ApprovalVerifier(h.store).verify(
      h.approval.approvalId, request, h.payloadDigest
    )).rejects.toThrow("APPROVAL_EXPIRED");
  });

  it("rejects an approval signed by an actor without the approver role", async () => {
    const h = harness();
    h.actors.set(h.approver.actorId, { ...h.approver, roles: ["operator"] });
    await expect(new ApprovalVerifier(h.store).verify(
      h.approval.approvalId, request, h.payloadDigest
    )).rejects.toThrow("APPROVER_SCOPE_DENIED");
  });

  it("rejects an injected coordinator that tries to bypass the immutable mutation switch", async () => {
    const h = harness();
    const execute = vi.fn(async () => ({ ok: true }));
    const fakeCoordinator = {
      prepare: vi.fn(async () => ({
        request,
        actorId: h.actor.actorId,
        payloadDigest: h.payloadDigest,
        intentEvidenceId: "fake-intent",
      })),
      recordOutcome: vi.fn(async () => ({ evidenceId: "fake-outcome" })),
    } as unknown as GovernanceCoordinator;
    const manager = new ConnectorManager(fakeCoordinator);
    manager.register({ name: "github", execute });

    const result = await manager.executeGoverned(
      "github", "createIssue", request.payload, request,
      { identity: h.identity, approval: { approvalId: h.approval.approvalId } }
    );

    expect(result).toMatchObject({ ok: false, reason: "MUTATING_EXECUTION_DISABLED" });
    expect(fakeCoordinator.prepare).toHaveBeenCalledOnce();
    expect(execute).not.toHaveBeenCalled();
    expect(fakeCoordinator.recordOutcome).not.toHaveBeenCalled();
  });

  it("does not query identity or invoke a connector when policy rejects the payload", async () => {
    const h = harness();
    const execute = vi.fn(async () => ({ ok: true }));
    const manager = new ConnectorManager(new GovernanceCoordinator(h.store));
    manager.register({ name: "github", execute });
    const invalidRequest = { ...request, payload: { title: "", unexpected: true } };

    const result = await manager.executeGoverned(
      "github",
      "createIssue",
      invalidRequest.payload,
      invalidRequest,
      {
        identity: h.identity,
        approval: { approvalId: h.approval.approvalId },
      }
    );

    expect(result).toMatchObject({ ok: false, reason: "INVALID_PAYLOAD" });
    expect(h.store.getActor).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it("does not invoke a connector when identity verification fails", async () => {
    const h = harness();
    const execute = vi.fn(async () => ({ ok: true }));
    const connector: Connector = { name: "github", execute };
    const manager = new ConnectorManager(new GovernanceCoordinator(h.store));
    manager.register(connector);

    const result = await manager.executeGoverned(
      "github",
      "createIssue",
      request.payload,
      request,
      {
        identity: { ...h.identity, signature: "invalid" },
        approval: { approvalId: h.approval.approvalId },
      }
    );

    expect(result).toMatchObject({ ok: false, reason: "IDENTITY_SIGNATURE_INVALID" });
    expect(execute).not.toHaveBeenCalled();
    expect(h.store.prepareExecution).not.toHaveBeenCalled();
  });

  it("does not invoke a connector when approval verification fails", async () => {
    const h = harness();
    h.store.getApproval = vi.fn(async () => null);
    const execute = vi.fn(async () => ({ ok: true }));
    const manager = new ConnectorManager(new GovernanceCoordinator(h.store));
    manager.register({ name: "github", execute });

    const result = await manager.executeGoverned(
      "github",
      "createIssue",
      request.payload,
      request,
      {
        identity: h.identity,
        approval: { approvalId: h.approval.approvalId },
      }
    );

    expect(result).toMatchObject({ ok: false, reason: "APPROVAL_UNAVAILABLE" });
    expect(execute).not.toHaveBeenCalled();
    expect(h.store.prepareExecution).not.toHaveBeenCalled();
  });

  it("does not consume approval or invoke connector while the release mutation gate is closed", async () => {
    const h = harness();
    const execute = vi.fn(async () => ({ ok: true }));
    const manager = new ConnectorManager(new GovernanceCoordinator(h.store));
    manager.register({ name: "github", execute });

    const result = await manager.executeGoverned(
      "github",
      "createIssue",
      request.payload,
      request,
      {
        identity: h.identity,
        approval: { approvalId: h.approval.approvalId },
      }
    );

    expect(result).toMatchObject({ ok: false, reason: "MUTATING_EXECUTION_DISABLED" });
    expect(execute).not.toHaveBeenCalled();
    expect(h.store.prepareExecution).not.toHaveBeenCalled();
  });

  it("fails closed when the identity store is unavailable", async () => {
    const h = harness();
    h.store.getActor = vi.fn(async () => {
      throw new Error("DATABASE_UNAVAILABLE");
    });
    const execute = vi.fn(async () => ({ ok: true }));
    const manager = new ConnectorManager(new GovernanceCoordinator(h.store));
    manager.register({ name: "github", execute });

    const result = await manager.executeGoverned(
      "github",
      "createIssue",
      request.payload,
      request,
      {
        identity: h.identity,
        approval: { approvalId: h.approval.approvalId },
      }
    );

    expect(result).toMatchObject({ ok: false, reason: "DATABASE_UNAVAILABLE" });
    expect(execute).not.toHaveBeenCalled();
  });
});

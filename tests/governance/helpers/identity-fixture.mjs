import { generateKeyPairSync, randomUUID } from "node:crypto";
import { AgentRuntime } from "../../src/governance/agent-runtime.mjs";
import { decisionEngine } from "../../src/governance/decision-engine.mjs";
import { createSignedApproval, TrustedIdentityRegistry } from "../../src/governance/identity-approval.mjs";

export const TEST_IDENTITY_ID = "test-operator-1";
const { publicKey, privateKey } = generateKeyPairSync("ed25519");

export const testIdentityRegistry = new TrustedIdentityRegistry({
  identities: [{
    identityId: TEST_IDENTITY_ID,
    publicKey,
    status: "active",
    allowedActions: ["github.issues.list"]
  }]
});

export function signedRequest(overrides = {}, approvalOptions = {}) {
  const request = {
    requestId: randomUUID(),
    decisionId: randomUUID(),
    actor: "untrusted-caller-claim",
    action: "github.issues.list",
    resource: "Ramyromel/luxionex",
    payload: { state: "open" },
    ...overrides
  };
  const proposal = decisionEngine.prepare(request);
  if (proposal.valid && approvalOptions.withApproval !== false) {
    request.approval = createSignedApproval({
      proposal,
      identityId: TEST_IDENTITY_ID,
      privateKey,
      policyVersion: approvalOptions.policyVersion ?? "1.0.0",
      ...(approvalOptions.now !== undefined ? { now: approvalOptions.now } : {}),
      ...(approvalOptions.lifetimeMs !== undefined ? { lifetimeMs: approvalOptions.lifetimeMs } : {}),
      ...(approvalOptions.nonce ? { nonce: approvalOptions.nonce } : {})
    });
  }
  return request;
}

export function createTestRuntime(options = {}) {
  return new AgentRuntime({
    identityRegistry: testIdentityRegistry,
    ...options
  });
}

export function signWithTestKey(proposal, options = {}) {
  return createSignedApproval({
    proposal,
    identityId: TEST_IDENTITY_ID,
    privateKey,
    policyVersion: options.policyVersion ?? "1.0.0",
    ...(options.now !== undefined ? { now: options.now } : {}),
    ...(options.lifetimeMs !== undefined ? { lifetimeMs: options.lifetimeMs } : {})
  });
}

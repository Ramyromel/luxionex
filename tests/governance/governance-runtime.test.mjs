import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { AgentRuntime } from "../../src/governance/agent-runtime.mjs";
import { EvidenceLedger } from "../../src/governance/evidence-ledger.mjs";
import { PolicyEngine } from "../../src/governance/policy-engine.mjs";
import { TrustedIdentityRegistry } from "../../src/governance/identity-approval.mjs";
import { CONTROL_CATALOG } from "../../src/governance/control-catalog.mjs";
import { readFile } from "node:fs/promises";
import {
  createTestIdentityRegistry, createTestRuntime, signedRequest, TEST_IDENTITY_ID
} from "./helpers/identity-fixture.mjs";

test("a public key cannot be registered under multiple identity IDs", () => {
  const { publicKey } = generateKeyPairSync("ed25519");
  assert.throws(() => new TrustedIdentityRegistry({
    identities: [
      { identityId: "read-only-operator", publicKey, status: "active", allowedActions: ["github.issues.list"] },
      { identityId: "privileged-operator", publicKey, status: "active", allowedActions: ["github.repository.delete"] }
    ]
  }), /public key fingerprint cannot be assigned to multiple identities/);
});

const readRequest = (overrides = {}) => signedRequest({
  requestId: "req-test-001",
  decisionId: randomUUID(),
  ...overrides
});

test("trusted Ed25519 identity and exact signed approval are required before execution", async () => {
  const ledger = new EvidenceLedger();
  const runtime = createTestRuntime({ ledger });
  let executorContext;
  const result = await runtime.run(readRequest(), async (context) => {
    executorContext = context;
    return { issues: 2 };
  });

  assert.equal(result.ok, true);
  assert.equal(executorContext.actor, TEST_IDENTITY_ID);
  assert.notEqual(executorContext.actor, "untrusted-caller-claim");
  assert.match(executorContext.identityKeyFingerprint, /^[a-f0-9]{64}$/);
  assert.equal(result.evidence.at(-1).outcome, "executed");
  assert.deepEqual(ledger.list().map((entry) => entry.type), [
    "approval_consumed", "decision", "outcome"
  ]);
  assert.equal(ledger.verify().valid, true);
});

test("missing signed approval is denied and executor is never called", async () => {
  const runtime = createTestRuntime();
  let calls = 0;
  const result = await runtime.run(signedRequest({}, { withApproval: false }), async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("APPROVAL_MISSING_OR_MALFORMED"));
});

test("caller-supplied actor name is not treated as an authenticated identity", async () => {
  const runtime = new AgentRuntime();
  let calls = 0;
  const result = await runtime.run(readRequest(), async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("IDENTITY_NOT_TRUSTED"));
});

test("tampering with a signed approval binding is rejected before execution", async () => {
  const runtime = createTestRuntime();
  const request = readRequest();
  request.approval = {
    payload: { ...request.approval.payload, resource: "attacker/other-repository" },
    signature: request.approval.signature
  };
  let calls = 0;
  const result = await runtime.run(request, async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("APPROVAL_BINDING_MISMATCH_RESOURCE"));
});

test("an approval cannot be reused even for the same decision", async () => {
  const ledger = new EvidenceLedger();
  const runtime = createTestRuntime({ ledger });
  const request = readRequest();
  let calls = 0;
  const first = await runtime.run(request, async () => { calls += 1; return "ok"; });
  const second = await runtime.run(request, async () => { calls += 1; return "replay"; });
  assert.equal(first.status, "executed");
  assert.equal(second.status, "blocked");
  assert.ok(second.reasons.includes("APPROVAL_ALREADY_CONSUMED"));
  assert.equal(calls, 1);
});

test("concurrent replay attempts consume the approval exactly once", async () => {
  const ledger = new EvidenceLedger();
  const runtimeA = createTestRuntime({ ledger });
  const runtimeB = createTestRuntime({ ledger });
  const request = readRequest();
  let calls = 0;
  const results = await Promise.all([
    runtimeA.run(request, async () => { calls += 1; return "A"; }),
    runtimeB.run(request, async () => { calls += 1; return "B"; })
  ]);
  assert.equal(results.filter((result) => result.status === "executed").length, 1);
  assert.equal(results.filter((result) => result.reasons?.includes("APPROVAL_ALREADY_CONSUMED")).length, 1);
  assert.equal(calls, 1);
  assert.equal(ledger.verify().valid, true);
});

test("expired signed approvals are rejected", async () => {
  const request = signedRequest({}, { now: Date.now() - 10 * 60 * 1000, lifetimeMs: 60 * 1000 });
  const runtime = createTestRuntime();
  let calls = 0;
  const result = await runtime.run(request, async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("APPROVAL_EXPIRED_OR_INVALID_TIME"));
});

test("trusted identity action scope is enforced independently of policy", async () => {
  const runtime = createTestRuntime({
    policies: new PolicyEngine({ allowedActions: ["github.repository.read"] })
  });
  const request = signedRequest({ action: "github.repository.read" });
  // Policy allows this action, but the identity key has not been granted that scope.
  let calls = 0;
  const result = await runtime.run(request, async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("IDENTITY_ACTION_NOT_ALLOWED"));
});

test("unknown action is denied and executor is never called", async () => {
  const runtime = createTestRuntime();
  let calls = 0;
  const result = await runtime.run(readRequest({ action: "github.repository.delete" }), async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("ACTION_NOT_EXPLICITLY_ALLOWED"));
});

test("state-changing action remains denied even with a caller-supplied approval flag", async () => {
  const runtime = createTestRuntime();
  let calls = 0;
  const result = await runtime.run(readRequest({
    action: "github.issues.create",
    approval: { approved: true, approvedBy: "caller" }
  }), async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("MUTATING_ACTION_DENIED_BY_DEFAULT"));
});

test("invalid requests are denied and leave an auditable record", async () => {
  const runtime = createTestRuntime();
  let calls = 0;
  const result = await runtime.run({ action: "github.issues.list" }, async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("INVALID_RESOURCE"));
});

test("payload contents and private key material are not copied into evidence", async () => {
  const ledger = new EvidenceLedger();
  const runtime = createTestRuntime({ ledger });
  await runtime.run(readRequest({ payload: { token: "do-not-store-this" } }), async () => "ok");
  const serialized = JSON.stringify(ledger.list());
  assert.equal(serialized.includes("do-not-store-this"), false);
  assert.equal(serialized.includes("PRIVATE KEY"), false);
  assert.match(ledger.list().find((entry) => entry.type === "decision").payloadDigest, /^[a-f0-9]{64}$/);
});

test("ledger detects a modified record", () => {
  const ledger = new EvidenceLedger();
  ledger.append({ type: "decision", requestId: "r1", outcome: "deny" });
  ledger.append({ type: "outcome", requestId: "r1", outcome: "blocked" });
  const records = ledger.list();
  assert.equal(ledger.verify(records).valid, true);
  records[0].outcome = "allow";
  assert.deepEqual(ledger.verify(records), {
    valid: false, failedAt: 1, reason: "RECORD_HASH_MISMATCH"
  });
});

test("executor failures are recorded and do not become successful results", async () => {
  const ledger = new EvidenceLedger();
  const runtime = createTestRuntime({ ledger });
  const result = await runtime.run(readRequest(), async () => { throw new Error("adapter unavailable"); });
  assert.equal(result.status, "failed");
  assert.equal(ledger.list().at(-1).outcome, "failed");
  assert.equal(ledger.verify().valid, true);
});

test("custom policy can narrow the allowlist but cannot bypass the runtime gate", async () => {
  const runtime = createTestRuntime({ policies: new PolicyEngine({ allowedActions: [] }) });
  let calls = 0;
  const result = await runtime.run(readRequest(), async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
});

test("authorization must be bound to the exact decision and request", async () => {
  const runtime = createTestRuntime({
    policies: {
      evaluate: (proposal) => ({
        decisionId: "another-decision",
        requestId: proposal.requestId,
        policyVersion: "test",
        allowed: true,
        status: "allow",
        reasons: [],
        controlIds: []
      })
    }
  });
  let calls = 0;
  const result = await runtime.run(readRequest(), async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("AUTHORIZATION_BINDING_MISMATCH"));
});

test("successful executor with undefined output is still recorded as executed", async () => {
  const ledger = new EvidenceLedger();
  const runtime = createTestRuntime({ ledger });
  const result = await runtime.run(readRequest(), async () => undefined);
  assert.equal(result.status, "executed");
  assert.equal(ledger.list().at(-1).outcome, "executed");
  assert.equal(ledger.verify().valid, true);
});

test("every implemented control has a unique ID and a declared acceptance test", async () => {
  const testSource = await readFile(new URL("./governance-runtime.test.mjs", import.meta.url), "utf8");
  const durableTestSource = await readFile(new URL("./durable-evidence-ledger.test.mjs", import.meta.url), "utf8");
  const allTestSource = `${testSource}\n${durableTestSource}`;
  const ids = CONTROL_CATALOG.map((control) => control.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const control of CONTROL_CATALOG) {
    assert.match(control.id, /^LUX-CTRL-[A-Z]+-\d{3}$/);
    assert.ok(control.objective);
    assert.ok(control.enforcement);
    assert.ok(control.acceptance);
    if (control.status === "implemented") {
      assert.ok(control.testRefs?.length, `${control.id} has no test references`);
      for (const testRef of control.testRefs) {
        assert.ok(allTestSource.includes(testRef), `${control.id} references missing test: ${testRef}`);
      }
    }
  }
});

test("implementation status explicitly discloses production gaps", async () => {
  const status = await readFile(new URL("../../docs/IMPLEMENTATION-STATUS.md", import.meta.url), "utf8");
  assert.match(status, /Production readiness: \*\*not established\*\*/);
  assert.match(status, /Remote immutable\/WORM evidence storage/);
  assert.match(status, /Key custody service/);
});

test("cyclic or non-JSON payload is denied without crashing the evidence path", async () => {
  const runtime = createTestRuntime();
  const payload = {};
  payload.self = payload;
  let calls = 0;
  const result = await runtime.run({
    requestId: "cyclic-payload",
    actor: "caller",
    action: "github.issues.list",
    resource: "Ramyromel/luxionex",
    payload
  }, async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("INVALID_PAYLOAD"));
  assert.equal(result.evidenceIntegrity.valid, true);
});

test("runtime refuses execution when the evidence chain cannot be verified", async () => {
  const ledger = {
    consumeOnce: () => ({ consumed: true }),
    append: () => undefined,
    list: () => [],
    verify: () => ({ valid: false, failedAt: 1, reason: "CHAIN_LINK_MISMATCH" })
  };
  const runtime = createTestRuntime({ ledger });
  let calls = 0;
  const result = await runtime.run(readRequest(), async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("EVIDENCE_INTEGRITY_FAILURE"));
});

test("revoked identity is denied even when its approval signature is valid", async () => {
  const identityRegistry = createTestIdentityRegistry();
  assert.equal(identityRegistry.revoke(TEST_IDENTITY_ID), true);
  const runtime = createTestRuntime({ identityRegistry });
  let calls = 0;
  const result = await runtime.run(readRequest(), async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("IDENTITY_NOT_ACTIVE"));
});

test("a valid signature remains bound to its original decision ID", async () => {
  const runtime = createTestRuntime();
  const request = readRequest();
  request.decisionId = randomUUID();
  let calls = 0;
  const result = await runtime.run(request, async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("APPROVAL_BINDING_MISMATCH_DECISIONID"));
});

test("approval is bound to the exact policy version", async () => {
  const runtime = createTestRuntime({
    policies: {
      version: "2.0.0",
      evaluate: (proposal) => ({
        decisionId: proposal.decisionId,
        requestId: proposal.requestId,
        policyVersion: "2.0.0",
        allowed: true,
        status: "allow",
        reasons: [],
        controlIds: []
      })
    }
  });
  let calls = 0;
  const result = await runtime.run(readRequest(), async () => { calls += 1; });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("APPROVAL_BINDING_MISMATCH_POLICYVERSION"));
});

test("a signed request does not need or trust a caller-supplied actor label", async () => {
  const runtime = createTestRuntime();
  const request = readRequest({ actor: undefined });
  let actor;
  const result = await runtime.run(request, async (context) => { actor = context.actor; });
  assert.equal(result.status, "executed");
  assert.equal(actor, TEST_IDENTITY_ID);
});

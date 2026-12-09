import test from "node:test";
import assert from "node:assert/strict";
import { AgentRuntime } from "../../src/governance/agent-runtime.mjs";
import { EvidenceLedger } from "../../src/governance/evidence-ledger.mjs";
import { PolicyEngine } from "../../src/governance/policy-engine.mjs";
import { CONTROL_CATALOG } from "../../src/governance/control-catalog.mjs";
import { readFile } from "node:fs/promises";

const readRequest = (overrides = {}) => ({
  requestId: "req-test-001",
  actor: "test-suite",
  action: "github.issues.list",
  resource: "Ramyromel/luxionex",
  payload: { state: "open" },
  ...overrides
});

test("authorized read-only action executes only after policy approval and records evidence", async () => {
  const ledger = new EvidenceLedger();
  const runtime = new AgentRuntime({ ledger });
  let calls = 0;
  const result = await runtime.run(readRequest(), async () => { calls += 1; return { issues: 2 }; });

  assert.equal(result.ok, true);
  assert.equal(calls, 1);
  assert.deepEqual(ledger.list().map((entry) => entry.type), ["decision", "outcome"]);
  assert.equal(ledger.list()[0].outcome, "allow");
  assert.equal(ledger.list()[1].outcome, "executed");
  assert.equal(ledger.verify().valid, true);
});

test("unknown action is denied and executor is never called", async () => {
  const runtime = new AgentRuntime();
  let calls = 0;
  const result = await runtime.run(readRequest({ action: "github.repository.delete" }), async () => { calls += 1; });

  assert.equal(result.ok, false);
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("ACTION_NOT_EXPLICITLY_ALLOWED"));
  assert.ok(result.evidence.some((entry) => entry.outcome === "deny"));
});

test("state-changing action remains denied even if a caller supplies an approval flag", async () => {
  const runtime = new AgentRuntime();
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
  const runtime = new AgentRuntime();
  let calls = 0;
  const result = await runtime.run({ action: "github.issues.list" }, async () => { calls += 1; });

  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("INVALID_ACTOR"));
});

test("payload contents are not copied into evidence", async () => {
  const ledger = new EvidenceLedger();
  const runtime = new AgentRuntime({ ledger });
  await runtime.run(readRequest({ payload: { token: "do-not-store-this" } }), async () => "ok");

  assert.equal(JSON.stringify(ledger.list()).includes("do-not-store-this"), false);
  assert.match(ledger.list()[0].payloadDigest, /^[a-f0-9]{64}$/);
});

test("ledger detects a modified record", () => {
  const ledger = new EvidenceLedger();
  ledger.append({ type: "decision", requestId: "r1", outcome: "deny" });
  ledger.append({ type: "outcome", requestId: "r1", outcome: "blocked" });
  const records = ledger.list();
  assert.equal(ledger.verify(records).valid, true);

  records[0].outcome = "allow";
  assert.deepEqual(ledger.verify(records), {
    valid: false,
    failedAt: 1,
    reason: "RECORD_HASH_MISMATCH"
  });
});

test("executor failures are recorded and do not become successful results", async () => {
  const ledger = new EvidenceLedger();
  const runtime = new AgentRuntime({ ledger });
  const result = await runtime.run(readRequest(), async () => { throw new Error("adapter unavailable"); });

  assert.equal(result.ok, false);
  assert.equal(result.status, "failed");
  assert.equal(ledger.list().at(-1).outcome, "failed");
  assert.equal(ledger.verify().valid, true);
});

test("custom policy can narrow the allowlist but cannot bypass the runtime gate", async () => {
  const runtime = new AgentRuntime({ policies: new PolicyEngine({ allowedActions: [] }) });
  let calls = 0;
  const result = await runtime.run(readRequest(), async () => { calls += 1; });

  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
});

test("authorization must be bound to the exact decision and request", async () => {
  const runtime = new AgentRuntime({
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
  const runtime = new AgentRuntime({ ledger });
  const result = await runtime.run(readRequest(), async () => undefined);

  assert.equal(result.status, "executed");
  assert.equal(ledger.list().at(-1).outcome, "executed");
  assert.equal(ledger.verify().valid, true);
});


test("every implemented control has a unique ID and a declared acceptance test", async () => {
  const testSource = await readFile(new URL("./governance-runtime.test.mjs", import.meta.url), "utf8");\n  const durableTestSource = await readFile(new URL("./durable-evidence-ledger.test.mjs", import.meta.url), "utf8");\n  const allTestSource = `${testSource}\\n${durableTestSource}`;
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
  assert.match(status, /Remote immutable\\/WORM evidence storage/);
  assert.match(status, /Authentication and trusted identity/);
});

test("cyclic or non-JSON payload is denied without crashing the evidence path", async () => {
  const runtime = new AgentRuntime();
  const payload = {};
  payload.self = payload;
  let calls = 0;
  const result = await runtime.run(readRequest({ payload }), async () => { calls += 1; });

  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("INVALID_PAYLOAD"));
  assert.equal(result.evidenceIntegrity.valid, true);
});

test("runtime refuses execution when the evidence chain cannot be verified", async () => {
  const ledger = {
    append: () => undefined,
    list: () => [],
    verify: () => ({ valid: false, failedAt: 1, reason: "CHAIN_LINK_MISMATCH" })
  };
  const runtime = new AgentRuntime({ ledger });
  let calls = 0;
  const result = await runtime.run(readRequest(), async () => { calls += 1; });

  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.ok(result.reasons.includes("EVIDENCE_INTEGRITY_FAILURE"));
});

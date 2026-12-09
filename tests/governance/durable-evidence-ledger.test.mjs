import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { FileEvidenceLedger } from "../../src/governance/file-evidence-ledger.mjs";
import { createTestRuntime, signedRequest } from "./helpers/identity-fixture.mjs";

async function withLedger(run) {
  const directory = await mkdtemp(path.join(tmpdir(), "luxionex-ledger-"));
  const filePath = path.join(directory, "evidence.jsonl");
  try {
    await run(filePath);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const event = (requestId, type = "decision") => ({
  type, requestId, decisionId: `decision-${requestId}`,
  action: "github.issues.list", outcome: "allow", payloadDigest: "a".repeat(64)
});

test("file ledger survives reopening and verifies its complete chain", async () => {
  await withLedger(async (filePath) => {
    const first = new FileEvidenceLedger({ filePath });
    await first.append(event("r1"));
    await first.append({ ...event("r1", "outcome"), outcome: "executed" });

    const reopened = new FileEvidenceLedger({ filePath });
    assert.equal((await reopened.verify()).valid, true);
    assert.equal((await reopened.list()).length, 2);
    assert.equal((await reopened.list({ requestId: "r1" })).length, 2);
  });
});

test("concurrent appenders serialize sequence allocation without chain forks", async () => {
  await withLedger(async (filePath) => {
    const ledgers = Array.from({ length: 4 }, () => new FileEvidenceLedger({ filePath }));
    await Promise.all(Array.from({ length: 24 }, (_, index) =>
      ledgers[index % ledgers.length].append(event(`r${index}`))
    ));
    const ledger = new FileEvidenceLedger({ filePath });
    const records = await ledger.list();
    assert.equal(records.length, 24);
    assert.deepEqual(records.map((record) => record.sequence), Array.from({ length: 24 }, (_, i) => i + 1));
    assert.equal((await ledger.verify()).valid, true);
  });
});

test("tampering is detected and append fails closed", async () => {
  await withLedger(async (filePath) => {
    const ledger = new FileEvidenceLedger({ filePath });
    await ledger.append(event("r1"));
    const content = await readFile(filePath, "utf8");
    const record = JSON.parse(content.trim());
    record.outcome = "deny";
    await writeFile(filePath, `${JSON.stringify(record)}\n`, { mode: 0o600 });

    assert.equal((await ledger.verify()).valid, false);
    await assert.rejects(() => ledger.append(event("r2")), { code: "LEDGER_INTEGRITY_FAILURE" });
  });
});

test("truncated final record is detected rather than silently discarded", async () => {
  await withLedger(async (filePath) => {
    await writeFile(filePath, '{"sequence":1}', { mode: 0o600 });
    const ledger = new FileEvidenceLedger({ filePath });
    assert.deepEqual(await ledger.verify(), {
      valid: false, failedAt: null, reason: "LEDGER_TRUNCATED_RECORD"
    });
    await assert.rejects(() => ledger.append(event("r2")), { code: "LEDGER_TRUNCATED_RECORD" });
  });
});

test("runtime awaits durable evidence writes and returns a verified execution record", async () => {
  await withLedger(async (filePath) => {
    const ledger = new FileEvidenceLedger({ filePath });
    const runtime = createTestRuntime({ ledger });
    let calls = 0;
    const result = await runtime.run({
      requestId: "durable-runtime-1", actor: "test-suite",
      action: "github.issues.list", resource: "Ramyromel/luxionex",
      payload: { state: "open" }
    }, async () => { calls += 1; return { count: 1 }; });
    assert.equal(result.status, "executed");
    assert.equal(calls, 1);
    assert.equal((await ledger.verify()).valid, true);
    assert.deepEqual((await ledger.list()).map((record) => record.type), ["approval_consumed", "decision", "outcome"]);
  });
});

test("runtime blocks before executor invocation when durable decision evidence cannot be written", async () => {
  await withLedger(async (filePath) => {
    await writeFile(filePath, '{"truncated":true}', { mode: 0o600 });
    const ledger = new FileEvidenceLedger({ filePath });
    const runtime = createTestRuntime({ ledger });
    let calls = 0;
    const result = await runtime.run({
      requestId: "corrupt-ledger-request", actor: "test-suite",
      action: "github.issues.list", resource: "Ramyromel/luxionex",
      payload: { state: "open" }
    }, async () => { calls += 1; });
    assert.equal(result.status, "blocked");
    assert.equal(calls, 0);
    assert.ok(result.reasons.includes("EVIDENCE_DECISION_PERSISTENCE_FAILURE"));
    assert.equal(result.evidenceIntegrity.valid, false);
  });
});

test("runtime distinguishes completed execution from missing outcome evidence", async () => {
  let appends = 0;
  const ledger = {
    consumeOnce: async () => ({ consumed: true }),\n    append: async () => {
      appends += 1;
      if (appends === 2) throw Object.assign(new Error("disk unavailable"), { code: "EIO" });
    },
    list: async () => [],
    verify: async () => ({ valid: true, recordsVerified: 1 })
  };
  const runtime = createTestRuntime({ ledger });
  let calls = 0;
  const result = await runtime.run({
    requestId: "outcome-write-failure", actor: "test-suite",
    action: "github.issues.list", resource: "Ramyromel/luxionex",
    payload: { state: "open" }
  }, async () => { calls += 1; return { completed: true }; });
  assert.equal(calls, 1);
  assert.equal(result.status, "evidence_failure");
  assert.equal(result.execution, "completed_unrecorded");
  assert.ok(result.reasons.includes("EXECUTION_COMPLETED_BUT_OUTCOME_EVIDENCE_NOT_PERSISTED"));
});

test("file ledger atomically consumes a signed approval nonce across concurrent instances", async () => {
  await withLedger(async (filePath) => {
    const ledgers = Array.from({ length: 4 }, () => new FileEvidenceLedger({ filePath }));
    const replayKey = "b".repeat(64);
    const attempts = await Promise.all(Array.from({ length: 16 }, (_, index) =>
      ledgers[index % ledgers.length].consumeOnce(replayKey, {
        requestId: "one-time-request",
        decisionId: "one-time-decision",
        identityId: "operator-1",
        approvalId: "approval-1"
      })
    ));
    assert.equal(attempts.filter((attempt) => attempt.consumed).length, 1);
    const ledger = new FileEvidenceLedger({ filePath });
    assert.equal((await ledger.list()).filter((record) => record.type === "approval_consumed").length, 1);
    assert.equal((await ledger.verify()).valid, true);
    assert.equal((await ledger.consumeOnce(replayKey, { requestId: "replay" })).consumed, false);
  });
});

test("one signed approval remains consumed after reopening the file ledger", async () => {
  await withLedger(async (filePath) => {
    const request = signedRequest({ requestId: "persistent-approval-replay" });
    const firstRuntime = createTestRuntime({ ledger: new FileEvidenceLedger({ filePath }) });
    let firstCalls = 0;
    assert.equal((await firstRuntime.run(request, async () => { firstCalls += 1; })).status, "executed");

    const reopenedRuntime = createTestRuntime({ ledger: new FileEvidenceLedger({ filePath }) });
    let secondCalls = 0;
    const replay = await reopenedRuntime.run(request, async () => { secondCalls += 1; });
    assert.equal(replay.status, "blocked");
    assert.ok(replay.reasons.includes("APPROVAL_ALREADY_CONSUMED"));
    assert.equal(firstCalls, 1);
    assert.equal(secondCalls, 0);
  });
});

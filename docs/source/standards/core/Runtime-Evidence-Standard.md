# LUXIONEX Runtime Evidence Standard

- ID: LUX-STD-EVID-001
- Version: 0.2
- Status: Draft — implementation baseline
- Authority: Enterprise Constitution → Governance Framework

## 1. Purpose

Define the minimum evidence required to demonstrate that a request was evaluated, allowed or denied, and either executed or blocked.

## 2. Required event sequence

A processed request MUST produce a decision event recording policy result/reasons and an outcome event recording blocked, executed, or failed status. An execution event without a prior allow decision is invalid.

The decision event MUST be persisted successfully before an executor is invoked. If that write fails, the runtime MUST block execution. If execution completes but outcome persistence fails, the runtime MUST return an explicit evidence-persistence failure and MUST NOT report the operation as fully evidenced.

## 3. Required metadata

Evidence MUST include evidence ID, sequence, timestamp, request ID, decision ID, action, resource, payload digest, policy version, control IDs, outcome, previous hash, and record hash. Raw payloads, secrets, and full executor outputs MUST NOT be persisted by default.

## 4. Integrity and durable local storage

Records are canonicalized and SHA-256 hashed. Each record references the previous record hash. Verification checks sequence continuity, predecessor links, and each record hash.

The in-memory adapter proves only internal consistency of the records presented during the process lifetime.

The local file adapter stores canonical JSON Lines, verifies the complete chain before appending, synchronizes each append, and uses an exclusive lock file to serialize cooperating local writers. A malformed, truncated, or tampered ledger MUST fail closed; the implementation MUST NOT silently skip invalid records or auto-repair the chain. A stale lock MUST be investigated rather than automatically removed.

A valid local hash chain does not prove trusted origin, authenticated actor identity, external time, non-repudiation, or resistance to an attacker with filesystem write access. Filesystem permissions and parent-directory trust are deployment prerequisites.

## 5. Retention and deployment status

Remote immutable/WORM storage, external anchoring, authenticated identity, access control, encryption-at-rest, formal retention/erasure policy, key custody, digital signatures, distributed locking, backup/recovery, and production deployment hardening are **not implemented**. The local file adapter is not a production audit system.

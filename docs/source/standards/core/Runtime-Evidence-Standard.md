# LUXIONEX Runtime Evidence Standard

- ID: LUX-STD-EVID-001
- Version: 0.1
- Status: Draft — implementation baseline
- Authority: Enterprise Constitution → Governance Framework

## 1. Purpose

Define the minimum evidence required to demonstrate that a request was evaluated, allowed or denied, and either executed or blocked.

## 2. Required event sequence

A processed request MUST produce a decision event recording policy result/reasons and an outcome event recording blocked, executed, or failed status. An execution event without a prior allow decision is invalid.

## 3. Required metadata

Evidence MUST include evidence ID, sequence, timestamp, request ID, decision ID, action, resource, payload digest, policy version, control IDs, outcome, previous hash, and record hash. Raw payloads, secrets, and full executor outputs MUST NOT be persisted by default.

## 4. Integrity

Records are canonicalized and SHA-256 hashed. Each record references the previous record hash. Verification checks sequence continuity, predecessor links, and each record hash.

A valid in-memory chain proves only internal consistency of the records presented. It does not prove trusted origin, durable storage, external timestamp, non-repudiation, or resistance to an attacker who can rewrite the whole ledger.

## 5. Retention and deployment status

The current reference implementation is process-local memory only. Durable storage, authenticated identity, access control, retention/erasure policy, key custody, digital signatures, external anchoring, and backup/recovery are **not implemented**. Production deployments MUST NOT rely on the in-memory ledger as an audit system.

# Governed Execution: Identity, Approval, Evidence and Neon Storage

**Implementation status:** Code and test adapters added on the review branch. No Neon database has been provisioned, no migration has been applied, and production execution remains disabled.

## Storage decision

Use **Neon PostgreSQL** for the governance control plane and evidence ledger.

Why PostgreSQL rather than process memory, JSON files, or object storage:

- Vercel Functions are stateless and can execute concurrently; local process memory is not a durable shared authority.
- Approval consumption and identity-nonce registration must be atomic across concurrent Function instances.
- Evidence ordering needs a shared, transactionally locked chain head.
- Relational constraints support unique approval IDs/nonces, actor references, and request/action binding.
- Neon provides managed PostgreSQL and a serverless HTTP driver suitable for Next.js/Vercel Functions.

The intended runtime adapter is the official `@neondatabase/serverless` driver, injected into `createNeonGovernanceCoordinator`. The driver dependency and Vercel database integration are not installed in this branch because no database integration is currently connected. Keep the pooled `DATABASE_URL` for Function traffic and a separate unpooled/direct connection for controlled schema migrations only. Never expose either connection string to client code.

## Execution contract

`Action Registry → Decision → Policy → Identity → Approval → Durable Intent Evidence → Connector Execution → Durable Outcome Evidence`

The sequence is deliberately split around the external side effect:

1. Resolve the exact action definition from the canonical registry.
2. Validate the policy and payload.
3. Verify an active actor's Ed25519 proof, key ID, action scope, request/resource binding, payload digest, timestamp, and nonce shape.
4. Verify an active approver's Ed25519 signature and approver role/scope. The signature binds approval ID, request ID, action ID, resource, payload digest, policy version, nonce, and expiry.
5. In one PostgreSQL function transaction, re-check current actor/approver state and approval binding, insert the actor nonce, consume the approval once, and append the execution-intent evidence row while advancing the locked chain head.
6. Only after the durable intent call returns may the connector be invoked.
7. Persist the outcome and result digest. If outcome persistence fails after the connector ran, return `indeterminate`; never automatically retry the connector because the remote side effect may already have occurred.

A failed database call, missing schema, missing actor, revoked actor, bad signature, expired approval, context mismatch, replay, or chain-head conflict must fail closed.

## Evidence integrity

Each ledger row stores the prior hash and a SHA-256 hash over the prior hash plus canonical event JSON. A singleton head row serializes append operations with `SELECT ... FOR UPDATE`. The append functions compare the caller's prior hash with the locked current head; a concurrent stale writer fails and its transaction rolls back, including identity-nonce insertion, approval consumption, and intent evidence. Application access is through SECURITY DEFINER functions with a fixed search path; the dedicated `luxionex_app` role receives read-only table access plus EXECUTE on those functions, not direct ledger or approval mutation privileges.

`NeonGovernanceStore.verifyEvidenceChain()` replays up to 100,000 ordered entries and checks every prior-hash link and event hash against the current head. Larger ledgers fail with an explicit verification-limit error rather than being reported as valid. This detects modification or truncation relative to the stored head; it does not provide independent external anchoring. A database owner able to rewrite both rows and head could rewrite the whole chain. External anchoring and independent backups remain future controls.

## Key and role boundaries

- Actor and approver private keys are never stored in this database; only public keys are.
- Identity enrollment, key rotation, suspension, and revocation require a separate privileged administration path. They are not exposed by the application API.
- Approval creation is also privileged and is not exposed by the application API.
- The application role must not be able to enroll actors or create approvals.
- The migration revokes PUBLIC execution on governance stored functions. Configure explicit grants for a dedicated least-privilege application role before connecting the project.

## Vercel configuration

1. Provision a Neon PostgreSQL project through the Vercel Marketplace integration or the Neon console.
2. Connect it to the LUXIONEX Vercel project and set `DATABASE_URL` for Preview and Production as encrypted server-side environment variables. Prefer the pooled connection string for Function traffic.
3. Keep migration credentials separate from the runtime role; do not use a database owner connection string as the public application runtime credential.
4. Add and lock `@neondatabase/serverless`, wire its query interface into `createNeonGovernanceCoordinator`, and pass the coordinator to the server-side ConnectorManager. This is a required integration task, not currently active.
5. Apply `docs/engineering/migrations/001-governance-ledger.sql` using a controlled migration identity.
6. Apply the migration's `luxionex_app` role grants, create a dedicated login through the provider console, and grant that login membership in `luxionex_app`. The runtime role has SELECT access and stored-function EXECUTE only; keep actor enrollment and approval creation outside this role.
7. Verify schema version, database connectivity, append/verify round-trip, concurrency, replay rejection, and backup/restore before considering any mutation activation.

## Current release guard

`MUTATION_EXECUTION_ENABLED` remains the immutable literal `false`. `github.createIssue` is registered as a mutating capability for policy and test coverage but cannot pass the release gate. The ordinary `execute()` path continues to use the central policy engine; the governed path requires a configured Neon coordinator.

No migration is automatically applied at application startup. The current default ConnectorManager has no coordinator injected and rejects governed writes with `GOVERNANCE_NOT_CONFIGURED`. Missing `DATABASE_URL` or missing schema must remain a hard failure, not a memory fallback.

## Verification boundary

The current tests use generated Ed25519 key pairs and a fake GovernanceStore to verify cryptographic and fail-closed control behavior. They do not prove a live Neon transaction, real Vercel environment configuration, independent ledger anchoring, production key custody, or end-to-end external connector execution. Those remain release gates.

# ADR 0002: PostgreSQL / Neon Persistence

- Status: Proposed; not implemented on current main
- Decision: PostgreSQL is the intended persistence target for durable governance state and evidence. Neon is the candidate managed PostgreSQL provider.
- Rationale: Governance approvals, nonce consumption, idempotency, and evidence chains require transactional durable storage rather than process memory.
- Consequences: No database-backed authorization, RLS, durable idempotency, or tamper-evident audit claim is valid until migrations, least-privilege roles, runtime connectivity, and integration tests are merged and verified.
- Revisit when: operational requirements select a different PostgreSQL provider or database topology.

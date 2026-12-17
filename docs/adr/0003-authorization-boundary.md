# ADR 0003: Server-Side Authorization Boundary

- Status: Accepted for current implementation; identity extensions proposed
- Decision: All connector dispatch through HTTP and Runtime must pass ConnectorManager, which enforces ActionRegistry and PolicyEngine decisions. API exposure is a stricter subset of the internal action registry.
- Rationale: Frontend checks and duplicated routing tables are not security boundaries. A single server-side dispatch gate reduces policy drift and supports consistent regression testing.
- Consequences: The current shared bearer token authenticates service access only. It is not an end-user identity or resource-ownership model. Mutations remain disabled until identity, approvals, and durable evidence are integrated.
- Revisit when: actor identity, tenant/resource authorization, signed approvals, and database-backed policy enforcement are implemented.

# ADR 0001: Next.js App Router as the HTTP Boundary

- Status: Accepted for the current foundation
- Decision: Use Next.js App Router route handlers as the current HTTP boundary.
- Rationale: The repository already uses Next.js for its application and deployment workflow; route handlers provide a colocated server-side boundary without introducing a second web framework.
- Consequences: Route handlers must enforce authentication, input limits, explicit action exposure, no-store behavior, and server-only boundaries. This decision does not itself provide authorization or production readiness.
- Revisit when: independent service deployment, queue-backed workloads, or a separate API lifecycle becomes necessary.

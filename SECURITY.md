# Security Policy

## Scope

This policy applies to the LUXIONEX application, API routes, runtime, connector integrations, and governance components in this repository.

LUXIONEX is proprietary software. Repository visibility does not grant reuse or redistribution rights.

## Reporting a vulnerability

Do not publish exploitable details in a public issue. Report suspected vulnerabilities privately through GitHub Security Advisories for this repository.

Include, where possible:
- A concise description and affected component.
- The affected commit SHA or branch.
- Reproduction steps and a minimal proof of concept.
- Expected and observed behavior.
- Security impact and realistic attack prerequisites.
- Suggested mitigation, if known.

Do not include live credentials, personal data, or production secrets in reports.

## Response

Reports will be triaged for reproducibility, scope, severity, and impact. Acknowledgement and remediation timelines depend on severity and available evidence; no fixed response-time guarantee is made by this repository.

## Current security limitations

The current implementation is not certified production-ready. In particular:
- The Agent API uses one shared service bearer token, not end-user identity.
- Only the read-only `github.repo` action is exposed through the Agent HTTP API.
- Connector mutations are disabled.
- PostgreSQL/Neon-backed authorization and durable audit evidence are not claimed on the current main implementation.
- Trace data is bounded in-memory metadata, not a durable audit log.
- Independent penetration testing and production operational review remain outstanding.

See [docs/THREAT-MODEL.md](docs/THREAT-MODEL.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the current boundaries and residual risks.

# Security

## Current security boundary

Milestone 1.1 exposes only health diagnostics and the local API reference. It does not implement login, sessions, authorization, CSRF protection, or customer-data APIs. Do not treat the foundation as launch-ready.

Foundation controls include strict configuration validation, safe request IDs, security headers, explicit CORS origin, log redaction, query-free request logging, generic internal-error responses, dependency timeouts, loopback-only development ports, and tenant-aware database references. Dependency readiness returns only `up`/`down` states, never exception messages or connection URLs. Swagger is disabled in production.

## Visual preferences

Milestone 1.2 adds only public foundation/appearance/component-guide routes and visual preferences. The validated `crm:appearance` value contains schema version, theme choice, and sidebar-collapse boolean. It contains no credentials or tenant context, and parsing retains only those allowed fields. Browser storage failure falls back to in-memory preferences; it never grants access. Authentication, permission guards, CSRF controls, and customer-data endpoints remain pending.

## Threat model for remaining Phase 1

| Threat                             | Required control before release                                                                |
| ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| Cross-tenant reads/writes and IDOR | Authenticated membership context, scoped data access, composite constraints, adversarial tests |
| Privilege escalation               | Server permission guards, organization-scoped roles, tested assignment rules                   |
| Owner lockout                      | Transactional protection for the last owner and ownership transfers                            |
| Account takeover                   | Argon2id, opaque server sessions, rotation/revocation, login throttling                        |
| Token theft or replay              | HttpOnly/Secure cookies, hashed single-use reset/verification/invitation tokens                |
| CSRF                               | SameSite cookies plus explicit CSRF token/origin validation for mutations                      |
| Account enumeration                | Consistent registration/recovery behavior and timing-aware responses                           |
| Secret disclosure                  | No sensitive serializers/log fields; redact headers and tokens; secrets outside source         |
| Audit tampering                    | Append-only application audit writes, restricted reads, documented retention                   |
| Invitation abuse                   | Expiry, single use, role constraints, authorized resend/revoke, verified recipient             |

## Local environment

The example database password is exclusively for local development, with PostgreSQL and Redis bound to `127.0.0.1`. No cloud resources are provisioned. Mailpit captures development mail; it is not a production delivery service. No root-workspace environment files or credentials should be copied into this project.

Production requires secret management, TLS, backups and restore drills, rate limiting, monitoring, secure cookie policy, mail delivery, security review, and completion of the Phase 1 acceptance scenarios. No claim of production security is made by the foundation tests.

# Security

## Current security boundary

Milestones 1.1–1.4 provide public foundation pages, real account authentication and membership-scoped workspace tenancy/onboarding. Registration/verification, login/logout, recovery, protected session management, CSRF, throttling, atomic workspace creation and authorized switching/reads are implemented. Full RBAC, invitation/team/customer-data APIs and complete Phase 1 release validation remain pending.

Foundation controls include strict configuration validation, safe request IDs, security headers, explicit CORS origin, log redaction, query-free request logging, generic internal-error responses, dependency timeouts, loopback-only development ports, and tenant-aware database references. Dependency readiness returns only `up`/`down` states, never exception messages or connection URLs. Swagger is disabled in production.

## Visual preferences

The validated `crm:appearance` value contains only version, theme choice, and sidebar-collapse boolean. Parsing whitelists these fields; storage failure falls back to in-memory preferences. Account identity, credentials, session tokens, and email links are never persisted in browser storage. A visual preference never establishes identity or tenant access.

## Authentication controls

See [Authentication](AUTHENTICATION.md) for the complete endpoint/behavior inventory and [ADR 0003](adr/0003-authentication.md) for decisions.

- Strict shared Zod input/output contracts; NFC-normalized 15–128-code-point passwords; Argon2id with 64 MiB/three iterations/one lane and independent salts.
- Opaque 256-bit session/email tokens, SHA-256 credential digests, single-use expiring links, eight-hour absolute/thirty-minute idle sessions, rotation at login, and server revocation. Password reset invalidates all sessions and reset links without automatic sign-in.
- Production host-only Secure/HttpOnly/SameSite=Lax cookies, exact configured Origin, JSON content type, signed session-bound double-submit CSRF proof on all authentication mutations, and no-store responses.
- Redis-backed atomic normalized-account/IP buckets, generic registration/recovery/resend and invalid-login responses, equivalent expensive password work for unknown accounts, and fail-closed Redis errors. No forwarding headers are trusted automatically.
- Account row locks serialize issuance/reset/revocation; ownership scopes every session operation. The active-session API never accepts a client-supplied user identity.
- Transactional SMTP outbox, AES-256-GCM encrypted pending content, bounded delivery leases/retries, and payload erasure after SMTP acceptance. Token columns contain only hashes. No preview API exposes links.
- Password/token/cookie values are excluded from request serializers. Error responses use curated codes/messages; Pino omits request queries, bodies, headers, and unsafe driver diagnostics. Fragment links and no-referrer avoid sending email credentials in request URLs/referrers.
- Browser state clears immediately after acknowledged logout/reset. Session checks do not keep idle sessions alive; explicit account activity updates last-seen time. Cross-tab messages carry no identity or credentials.

These account controls have local behavioral, HTTP/database, browser, and automated accessibility coverage. Organization authorization is a separate membership boundary; a deployed production environment remains unverified.

## Organization boundary

See [Tenancy](TENANCY.md) and [Tenancy review](TENANCY_REVIEW.md). Verified membership establishes organization context, and workspace data queries repeat user/organization/membership predicates. Client headers and active selection are never grants. Missing/foreign workspace responses are indistinguishable; directory cursors are account/search-scoped. Mutations share the existing Origin/JSON/session-CSRF boundary and reject unknown identity/role fields. Creation/selection serialize with session revocation using account locks and conditional active-session updates.

Creation retries are deduplicated by account/request key and normalized payload digest. Replays cannot restore lost membership. Scoped cache keys, aborted old requests, private-cache clearing on auth changes, and server-refetched cross-tab selection prevent old-scope data from painting a new workspace. Directory/session polling is passive. RLS, fine-grained permission guards, role management and invitation/owner safeguards are still separate future work; no CRM data API is exposed.

## Dependency review

The 2026-11-27 full-workspace `pnpm audit --json` scan reports zero advisories after explicit overrides for `glob` 14.0.2, `minimatch` 11.0.1, and Prisma configuration's `effect` 3.22.1. These fix GHSA-3g3m-2fjr-6pw4, GHSA-g3hv-75wg-m249, and GHSA-7589-6fvf-x4pw, all found in development/tooling paths. Node 24 compatibility, Prisma generation/migrations, and test/build behavior are checked after the upgrades. Recheck on dependency changes and during milestone 1.7.

New direct runtime dependencies have immediate consumers: Argon2 password hashing (MIT), Nodemailer SMTP (MIT-0), cookie-parser (MIT), React Hook Form/Zod resolver (MIT), and frontend Zod contracts (MIT). Versions are pinned; hashing, transport, and form boundaries keep replacements localized. Build permission is explicit for the Argon2 native addon. No new authentication vendor or external service is required.

## Threat model for remaining Phase 1

| Threat                              | Required control before release                                                                    |
| ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| Cross-tenant reads/writes and IDOR  | Authenticated membership context, scoped data access, composite constraints, adversarial tests     |
| Privilege escalation                | Server permission guards, organization-scoped roles, tested assignment rules                       |
| Owner lockout                       | Transactional protection for the last owner and ownership transfers                                |
| Tenant mutation CSRF                | Reuse the existing Origin/CSRF boundary for future organization/team mutations                     |
| Production cookie/session transport | Verify shared-origin TLS, trusted-proxy configuration, and secure-cookie behavior after deployment |
| Audit tampering                     | Append-only application audit writes, restricted reads, documented retention                       |
| Invitation abuse                    | Expiry, single use, role constraints, authorized resend/revoke, verified recipient                 |

## Local environment

The example database password is exclusively for local development, with PostgreSQL and Redis bound to `127.0.0.1`. No cloud resources are provisioned. Mailpit captures development mail; it is not a production delivery service. No root-workspace environment files or credentials should be copied into this project.

`pnpm env:setup` generates a random project-local `AUTH_SECRET` and preserves valid existing values. Production configuration requires HTTPS and authenticated SMTP; SMTP enforces TLS. Keep secrets in the deployment's secret manager. Plan rotation around encrypted pending mail and explicit session revocation; do not silently regenerate a deployed key.

Production release still requires deployment-specific TLS/proxy verification, backup/restore, delivery monitoring and queue maintenance, retention/cleanup, remaining tenant/permission controls, and the full Phase 1 acceptance/security review. OAuth/MFA/passkeys and enterprise identity providers remain future work from the master specification.

# Security

## Current security boundary

Milestones 1.1–1.6 provide public foundation pages, real account authentication, membership-scoped tenancy/onboarding and permission-based collaboration. Registration/verification, login/logout, recovery, session management, CSRF, throttling, workspace creation/switching, fixed roles/grants, invitations, member/team administration and last-owner protection are implemented. Phase 1 passed local release validation. Core CRM adds scoped lead, contact, company, deal, pipeline, conversion, and assignment APIs.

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

Creation retries are deduplicated by account/request key and normalized payload digest. Replays cannot restore lost membership. Scoped cache keys, aborted old requests, private-cache clearing on auth changes, and server-refetched cross-tab selection prevent old-scope data from painting a new workspace. Directory/session/access polling is passive. Application authorization and compound database constraints enforce CRM tenancy. Row-level security remains deferred.

## Collaboration boundary

See [Authorization](AUTHORIZATION.md), [Authorization review](AUTHORIZATION_REVIEW.md) and [ADR 0005](adr/0005-authorization-collaboration.md). Tenant endpoints require explicit permission metadata and current database grants, repeated in read predicates. Mutations lock the acting account then organization and recheck session/membership/grants inside the transaction. Central assignment restrictions prevent Admin self-promotion or peer/Owner management and require destination grants to fit actor authority. Owner counts under the organization lock prevent concurrent removal/demotion of the last Owner. Team membership never grants permissions.

Invitations use seven-day 256-bit fragment secrets, credential digests, matching verified email, current inviter permission/assignment checks and conditional single-use acceptance. Existing memberships retain their roles. Resend rotates the link; revoke/accept/inviter removal cancels pending delivery. Outbox jobs have compound organization/invitation/generation scope and revalidate inviter authority before SMTP. Mail already accepted by SMTP cannot be recalled; acceptance remains authoritative after concurrent changes. Issue/resend/inspect/accept use Redis throttling. The account-level invitation prefix shares exact Origin/JSON/session-CSRF and no-store controls.

Browser permissions control presentation only. Current access refreshes passively on focus/every sixty seconds; a changed scope or grant set closes obsolete dialogs. Denied access hides private content, and backend checks apply immediately even before browser refresh. No invitation credential or identity is stored in browser persistence.

## CRM directory boundary

Lead, contact, company, deal, pipeline, conversion, and assignment requests use the shared verified-session, organization, and permission guards. Reads repeat current grants in query predicates, including related labels, counts and cursor lookups. Write transactions recheck the session and grants under the account and organization locks. Revisions detect stale edits and deletes. Compound foreign keys enforce same-workspace ownership, company relationships and conversion links. Assignment and conversion recheck additional resource grants under the organization lock. Only current workspace memberships can receive assignments.

CRM audit entries use generic resource labels and record IDs. Lead and contact fields, owner names, and company names are excluded from CRM audit entries. Deal writes recheck stage and related-record grants and scope destination identifiers in the transaction. Pipeline changes and deal moves serialize under the organization lock. Exact-Origin JSON and the session-bound CSRF proof protect all CRM writes. Activity queries additionally repeat the current parent-record grant. File validation checks supported extensions, content signatures or UTF-8 text, decoded size and storage quotas. Downloads use attachment disposition, an octet-stream response and no-store caching. [Activities](ACTIVITIES.md) [CRM directory](CRM_DIRECTORY.md)

## Dependency review

On 2026-12-01 the full-workspace registry scan identified advisories for `glob` and `cross-spawn`. The workspace now resolves these packages to `glob` 14.0.6 and `cross-spawn` 7.1.0. The full `pnpm audit --json` scan reported zero advisories after the updates. Existing minimum patches for `minimatch` and Prisma configuration's `effect` remain pinned. [Phase 1 release validation](RELEASE_VALIDATION.md#dependency-updates) records the audit and compatibility checks.

New direct runtime dependencies have immediate consumers: Argon2 password hashing (MIT), Nodemailer SMTP (MIT-0), cookie-parser (MIT), React Hook Form/Zod resolver (MIT), and frontend Zod contracts (MIT). Versions are pinned; hashing, transport, and form boundaries keep replacements localized. Build permission is explicit for the Argon2 native addon. No new authentication vendor or external service is required.

## Threat model and release controls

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

Production release still requires deployment-specific TLS/proxy verification, backup/restore, delivery monitoring and queue maintenance, and retention/cleanup. The [Phase 1 release validation](RELEASE_VALIDATION.md) describes the local evidence and the remaining production checks. OAuth/MFA/passkeys and enterprise identity providers remain future work from the master specification.

## Settings and audit boundary

Settings repeat current account/session or membership/grants under existing locks. Strict mutation schemas and revisions reject injected ownership fields and stale overwrites. General editing uses organization.update; workspace history uses audit.read. Personal history always derives account scope from the session. Notification recipient/team compound foreign keys and current teams.read predicates protect both reads and acknowledgements.

Closed audit actions and field/role/count metadata are awaited inside each relevant domain transaction. Audit failure rolls back the associated write. Snapshots contain display/resource names, not credentials, recipient email or raw requests. Legacy metadata is sanitized before presentation. Scope XOR is enforced by PostgreSQL; there is no history mutation API. This is application-level append-only behavior, not privileged-database tamper resistance. Retention/archive and deployment monitoring remain operational decisions.

Browser settings retain original form revisions/drafts through refetch failures, cancel obsolete scoped reads and bind appearance acknowledgements to the initiating account. Home cache keys include grants; lower-role home responses contain no audit events. [Settings/audit review](SETTINGS_AUDIT_REVIEW.md) records targeted verification and remaining limits.

## Directory extension safeguards

Search, filtering, and exports repeat workspace and record grants. Personal saved views derive their owner from the authenticated membership. Custom values are validated against the scoped field definition. Bulk changes and merges recheck permissions, revisions, and record identity in the same transaction as their writes. CSV import validates row formats and same-workspace links before creating any rows. Export escapes cells that could be interpreted as spreadsheet formulas. [Directory extensions](DIRECTORY_EXTENSIONS.md)

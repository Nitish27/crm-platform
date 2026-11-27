# Summary: Phase 1, milestone 1.3 — Authentication

Status: complete with local verification. All three plan tasks are implemented. Phase 1 remains in progress; tenancy/onboarding and CRM features remain pending.

## Results

1. **Security/contracts:** shared strict Zod schemas, Unicode/NFC password policy, Argon2id, opaque credential generation/digests, safe auth problems, production host cookies, session-bound signed CSRF, exact Origin/JSON enforcement, atomic Redis throttling, and generated local environment secret.
2. **Persistent accounts/mail:** registration, verification/resend, verified sign-in, logout, password recovery/reset, session expiry/rotation/owner-scoped revocation, protected HTTP endpoints, account-row transaction locks, and an encrypted PostgreSQL SMTP outbox with leases/retries and payload erasure. Added one non-destructive migration.
3. **UI/acceptance:** real sign-up/in, verification/resend and recovery screens; protected account/security page, account menu, current/other session controls and password confirmation; cross-tab sign-out, same-page link handling, accessible errors/pending/success states; shared-contract OpenAPI, isolated browser cleanup, Mailpit CI configuration and handoff docs.

## Evidence

- Frozen offline install, lint, type checks, schema generation/validation, migration, and all four builds pass.
- 30 API/web unit/HTTP tests and 16 real PostgreSQL integration cases pass.
- All 64 desktop/mobile Chromium cases pass against development and again against production web assets. This includes the original 48 shell/foundation cases and 16 auth/security cases.
- Actual local SMTP messages drive browser verification/recovery. Integration checks reproduce SMTP failure, preserve encrypted content, retry to Mailpit, and confirm content erasure after delivery.
- Axe reports no violations in tested WCAG A/AA rules; screenshots for auth/security and overlays were inspected in desktop/mobile themes, with narrow reflow checked. Manual screen readers and native zoom remain unverified.
- Final full-workspace advisory scan reports zero advisories after tooling overrides; Node 24 compatibility, Prisma and Jest behavior pass after updates.
- The documented development command serves web/readiness/session/OpenAPI successfully. Temporary app servers were stopped; local infrastructure remains running. Formatting/whitespace checks are recorded at handoff.

## Review adjustments

- Kept the existing React/Vite + NestJS + Prisma architecture and semantic UI patterns. No external auth vendor or backend rewrite was introduced.
- Added a transactional encrypted mail outbox for reliable local SMTP without plaintext queued links or account-enumeration timing tied to SMTP.
- Preserved the router's shared session promise across React development remounts and explicitly pre-bundled lazy form dependencies.
- Corrected same-page fragment capture/reset, duplicate error announcements, narrow-screen link naming, and inline-link distinction after failing browser cases.
- Added NFC/code-point password edges, immediate account-state clearing after acknowledged logout/reset, and idle checks that distinguish passive probes from real account activity.
- Derived OpenAPI schemas through Swagger's public types and the shared contracts. Tooling advisory overrides were verified without changing Prisma major version or Node defaults.

## Continuation boundary

Use `docs/PROGRESS.md` and `docs/AUTHENTICATION.md`. Next is milestone 1.4 when requested: organization creation/switching, membership-derived tenant context, scoped repositories, onboarding, and adversarial access checks. Authentication alone does not grant tenant access. No remote push, deployment, paid resource, organization/team implementation or CRM functionality is included.

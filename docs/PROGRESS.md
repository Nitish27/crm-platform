# Progress

Updated: 2026-11-27 (Asia/Kolkata).

## Current state

- Phase: **1 — SaaS foundation, in progress**.
- Completed milestones: **1.1 Repository/infrastructure**, **1.2 Design system/application shell**, and **1.3 Authentication**, locally verified.
- Next milestone: **1.4 — Tenancy and onboarding**, awaiting the user's instruction.
- Working name: `crm-platform`; brand/domain/remote repository remain undecided.
- Local branch: `feat/authentication`.
- Source: [shared planning conversation](https://chatgpt.com/share/6b082f46-d708-83e8-a94a-206a6405e680), preserved in [MASTER_SPEC.md](MASTER_SPEC.md).

## Completed functionality

- Independent pnpm/Turborepo React/Vite + NestJS + Prisma/PostgreSQL workspace, shared contracts/configuration, strict types, safe diagnostics/logging, and local Swagger.
- Existing tenant-aware schema constraints, separate PostgreSQL/Redis/Mailpit services, and isolated test-database safety remain intact. See the 1.1 summary for its initial infrastructure verification.
- Shared semantic UI/tokens, self-hosted Geist, persistent light/dark/system and compact-sidebar preferences, responsive desktop/mobile shell, keyboard command palette, interactive Interface kit, and recovery states.
- Real registration, verification/resend, verified-email login, logout, forgot/reset password, and password-change notification through local SMTP.
- NFC-normalized Unicode password policy, salted Argon2id, 256-bit opaque cookie credentials with hashed storage, session rotation, eight-hour absolute/thirty-minute idle expiry, and server revocation.
- Exact-Origin/JSON/session-bound signed CSRF protection and atomic shared Redis account/IP throttling. Public account responses are generic; unknown accounts perform equivalent expensive password work.
- Protected account-security page with real current/other sessions, manual refresh, individual revocation, password-confirmed revocation of other sessions, and account-menu sign-out.
- Real auth screens with labeled validation, visibility/autocomplete, pending/error/success feedback, same-page email-link replacement, fragment removal, protected-route refresh, and cross-tab sign-out. Account state is never persisted in browser storage.
- Transactional encrypted mail outbox with leases, bounded retries and payload erasure after delivery. Credential mutations serialize on the account row; concurrent reset consumes a link once and revokes all sessions.
- Updated CI configuration includes Mailpit, a generated test secret, both browser serving modes, and cleanup limited to generated accounts in the validated test database.

## Verification actually executed for 1.3

| Check                           | Result                                                                                                                            |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Frozen offline installation     | Passed after dependency security fixes                                                                                            |
| Prisma generation/validation    | Passed; additive mail migration applied to app and test databases without resets                                                  |
| `pnpm lint`                     | Passed, zero warnings                                                                                                             |
| `pnpm typecheck`                | Passed across the workspace                                                                                                       |
| `pnpm test`                     | **30 passed**: 17 API/security/runner tests and 13 web tests                                                                      |
| `pnpm test:integration`         | **16 passed** against real PostgreSQL: 9 authentication/HTTP scenarios and 7 tenant-constraint cases                              |
| `pnpm build`                    | API, web, contracts and UI passed; no large-chunk warnings                                                                        |
| `pnpm test:e2e`                 | **64 passed**, desktop/mobile Chromium with Vite development                                                                      |
| `pnpm test:e2e:preview`         | **Same 64 passed**, actual production web assets with the compiled local API                                                      |
| Full workspace dependency audit | **Zero advisories** after fixing three tooling dependencies                                                                       |
| Axe/screenshots                 | No violations in tested WCAG A/AA rules; desktop/mobile auth/security, dialogs and existing shell visuals inspected               |
| Reflow                          | Account/security at 320px; existing foundation also at 640/768px and zoom-equivalent width                                        |
| `pnpm dev` smoke                | Web, readiness, anonymous session/CSRF boundary and generated OpenAPI returned 200; PostgreSQL/Redis up; 11 auth paths documented |
| Formatting/whitespace           | Checked at final handoff                                                                                                          |

This is 46 passing unit/HTTP/database tests plus 64 browser cases executed in each of two web modes. Authentication browser flows use real Mailpit messages, not mocked account responses. Intentional connection/bundle failures verify recovery; they produce expected browser diagnostics in those tests. Temporary application servers were stopped after checks; local infrastructure remains running.

## Findings resolved during implementation

- Session startup shared between the router and React Query was cancelled by development observer remounts. The shared startup promise now survives remounts; direct protected-route reload passes in both builds.
- Lazy form dependencies now pre-bundle consistently in Vite, avoiding dependency replacement while a route first renders.
- Email fragments arriving on an already-open auth route now reset the flow and capture the new token. Old/replayed links remain invalid; tokens are removed from the address bar.
- Removed duplicate alert regions, named the narrow-screen sign-in link, and underlined the inline security recovery link after browser/accessibility failures.
- Password length now counts Unicode code points after NFC normalization; valid non-BMP passwords work through registration/login/reset.
- Successful logout/reset immediately clears local account data even if later connectivity fails.
- Passive session checks do not extend idle time; deliberate authenticated access does. Session-list refresh is explicit/focus-driven.
- Patched tooling advisories with `glob` 14.0.2, `minimatch` 11.0.1, and Prisma configuration's `effect` 3.22.1. Prisma generation/migrations and all tests/builds passed after the overrides.
- Retained Node 24.22.0 explicitly; did not change global Node defaults or touch sibling projects.

## Remaining functionality and limits

- **1.4–1.7 remain pending:** organization creation/switching/onboarding, membership-derived tenant context, scoped repositories, RBAC/teams/invitations, last-owner rules, profile/workspace settings, audit history, real customer workspace home, and full release validation.
- Authentication establishes a verified user. Existing compound foreign keys and `SessionGuard` do not implement tenant authorization.
- No CRM records, billing, AI, OAuth/MFA/passkeys, demo credentials, remote repository, deployment or paid resource was created.
- Production SMTP/TLS/proxy behavior, backup/restore, retention/cleanup/queue monitoring and deployed security remain unverified. CI is configured but has not run on GitHub.
- Automated accessibility results cover tested rules/states only. Manual VoiceOver/NVDA and native browser zoom have not been performed.
- Jest's VM-modules and Playwright's color-environment notices are tooling messages; the intentional failure tests also emit expected diagnostics. The prior vulnerable/deprecated glob versions have been replaced.

## Decisions and continuation

Read [Authentication](AUTHENTICATION.md), [Security](SECURITY.md), [Architecture](ARCHITECTURE.md), and ADRs [0001](adr/0001-foundation.md), [0002](adr/0002-application-shell.md), [0003](adr/0003-authentication.md).

1. Run `nvm use` as needed, then `pnpm env:setup`, `pnpm infra:up`, `pnpm db:generate`, `pnpm db:migrate`, and `pnpm dev`. Register and verify through local Mailpit; no seed password is provided.
2. On the user's instruction, plan **1.4 — Tenancy and onboarding**: create/select organizations, derive active membership on the server, scope data access, and add adversarial cross-tenant HTTP tests.
3. Reuse the account guard and extend the existing Origin/CSRF boundary to new cookie-authenticated mutations outside `/auth`. Never accept an organization ID as proof of access.
4. Preserve the verified auth/shell/diagnostics and update this handoff with actual results. Phase 2 requires explicit user approval.

# Progress

Updated: 2026-11-27 (Asia/Kolkata).

## Current state

- Phase: **1 — SaaS foundation, in progress**.
- Completed milestones: **1.1 Repository/infrastructure**, **1.2 Design system/application shell**, **1.3 Authentication**, and **1.4 Tenancy/onboarding**, locally verified.
- Active milestone: **1.5 — Roles, permissions and teams**, authorized and in progress. Plans 1.5A–D and ADR 0005 record execution; the verification table below remains the completed 1.4 baseline until final 1.5 acceptance.
- **CRM features remain pending.** Settings/audit and complete Phase 1 release validation are also pending.
- Working name: `crm-platform`; brand/domain/remote repository remain undecided.
- Local branch: `feat/roles-permissions-teams`.
- Source: [shared planning conversation](https://chatgpt.com/share/6b082f46-d708-83e8-a94a-206a6405e680), preserved in [MASTER_SPEC.md](MASTER_SPEC.md).

## Completed functionality

- Independent React/Vite + NestJS modular monolith, pnpm/Turborepo, strict TypeScript, shared Zod contracts/UI/configuration, safe diagnostics/logging and local Swagger.
- PostgreSQL/Prisma compound tenant constraints, isolated PostgreSQL/Redis/Mailpit services, additive migrations, test-database safety and scoped cleanup.
- Semantic tokens/components, self-hosted Geist, light/dark/system themes, compact/mobile navigation, keyboard command menu, Interface kit and recovery states.
- Real registration/verification/resend, login/logout, password recovery, Argon2id, hashed opaque cookie credentials, rotation, absolute/idle expiry, revocation, exact-Origin/session-CSRF checks, Redis throttling and encrypted durable SMTP outbox.
- Protected account security with actual sessions, revoke/revoke-others, password confirmation, cross-tab sign-out and private-cache clearing.
- Strict organization creation, searchable/paginated membership directory, session-local selection, membership-derived tenant guard and scoped organization repository.
- Atomic organization/Owner/membership/settings/request/selection creation. Account-scoped request UUIDs safely replay concurrent or uncertain requests and reject changed details.
- Two-step onboarding, first-run entry, additional workspaces, real workspace directory/home/menu, safe switching/reload, cache cancellation and cross-tab refresh.
- Workspace summary uses actual name, identifier, role, member count, time zone, creation date and initial completed checks. Invitations, sales metrics and CRM records are not fabricated.

## Verification executed for milestone 1.4

Node **24.22.0** and pnpm **12.23.0**, with the Node path explicitly selected for commands. These are local results; CI has not run on a remote repository.

| Check                           | Result                                                                                                                                             |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frozen offline installation     | Passed; lockfile unchanged, no new dependency                                                                                                      |
| Prisma generation/validation    | Passed with installed Prisma 7                                                                                                                     |
| `pnpm db:migrate`               | Two additive 1.4 migrations applied to local application DB without reset; test DB migrated independently                                          |
| `pnpm lint` / `pnpm typecheck`  | Passed across the workspace                                                                                                                        |
| `pnpm test`                     | **34 passed**: 18 API/HTTP/security tests and 16 web tests                                                                                         |
| `pnpm test:integration`         | **28 passed** on real PostgreSQL: 12 organization boundary, 9 auth/HTTP and 7 tenant-constraint scenarios                                          |
| `pnpm build`                    | API, web, contracts and UI passed; no large-chunk warnings                                                                                         |
| `pnpm test:e2e`                 | **78 passed**, desktop/mobile Chromium, Vite development                                                                                           |
| `pnpm test:e2e:preview`         | **Same 78 passed**, compiled API and actual production web assets                                                                                  |
| Final error-copy regression     | 2 targeted cases passed in each web mode after making shared 404 text suitable for both account and workspace requests                             |
| Full-workspace dependency audit | **Zero advisories**                                                                                                                                |
| Accessibility/visual review     | Tested axe WCAG A/AA rules pass in both themes; keyboard forms/menu/progress, 320px reflow and desktop/mobile screenshots reviewed                 |
| `pnpm dev` smoke                | Web, readiness and anonymous session returned 200; directory rejected anonymous access with 401/no-store; all 5 organization operations documented |
| OpenAPI authentication          | All organization security requirements refer to the declared cookie scheme; API rebuilt/typechecked after metadata correction                      |

This is **62 unit/HTTP/database checks**, plus **78 browser cases in each of two web modes**. Email/account/workspace journeys use the real local API/PostgreSQL/Redis/Mailpit. Intentional network/bundle failures and one delayed old-scope response test actual recovery and emit expected diagnostics.

Formatting/whitespace checks passed. Temporary development/compiled/browser servers have been stopped; local infrastructure remains running.

## Findings resolved

- Creation retries share an account lock and normalized digest; concurrent retries and a lost successful acknowledgement create one organization.
- Every tenant view repeats user/organization/membership scope after its guard. Unknown/foreign IDs and forged context cannot reveal another workspace; removed membership invalidates selection/read/switch/replay.
- Workspace selection stays independent between login sessions. Explicit reads keep their scope during another tab's switch; aborted old responses cannot paint the new workspace.
- Added a membership directory index and account/search-owned bounded cursors; selected context remains visible outside a page/search.
- Passive directory polling preserves idle expiry. Mutations recheck active sessions under the credential-revocation account lock.
- Fixed highlighted-menu contrast and nonmodal menu accessibility without disabling checks.
- Lifted wizard state above directory refreshes after a failing cross-tab draft regression.
- Preserved established authentication connection-recovery text while sharing CSRF transport; corrected the OpenAPI cookie-scheme reference.
- Existing auth/shell behavior remains covered in both web modes. Prior authentication hardening and dependency overrides remain intact; see the 1.3 summary.

## Remaining scope and limits

- **1.5:** complete default roles/permissions, backend permission guards, invitations, member/team administration, privilege-escalation tests and last-owner protection. Only necessary Owner bootstrap exists today.
- **1.6:** profile/workspace settings editing, audit writes/history and full workspace-home/checklist expansion.
- **1.7:** complete Phase 1 release/readiness acceptance.
- CRM, billing, AI, OAuth/MFA/passkeys, remote push, deployment and paid resources were not implemented.
- RLS and idempotency-record retention need their own designed strategies. Workspace edit/delete/member-management APIs are not exposed.
- Production HTTPS/proxy/SMTP behavior, backup/restore, retention/cleanup/queue monitoring and deployed security remain unverified. Manual VoiceOver/NVDA and native browser zoom have not been performed.

## Continuation

Read [Tenancy](TENANCY.md), [Tenancy review](TENANCY_REVIEW.md), [Authentication](AUTHENTICATION.md), [Security](SECURITY.md), [Architecture](ARCHITECTURE.md), and [ADR 0004](adr/0004-tenancy-onboarding.md).

1. Use Node 24, then `pnpm env:setup`, `pnpm infra:up`, `pnpm db:generate`, `pnpm db:migrate`, and `pnpm dev`.
2. Register and verify through local Mailpit. Sign-in opens workspace home or onboarding. Use the workspace menu/directory to create/select organizations; no reusable credentials are seeded.
3. Next is **1.5 — Roles, permissions and teams**, when requested. Preserve membership-scoped repositories, compound constraints, Origin/CSRF, session activity rules and tenant cache isolation.
4. Keep CRM pending. Phase 2 requires explicit user approval.

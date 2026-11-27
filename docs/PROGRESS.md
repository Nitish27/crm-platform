# Progress

Updated: 2026-11-27 (Asia/Kolkata).

## Current state

- Phase: **1 — SaaS foundation, in progress**.
- Completed locally: **1.1 Repository/infrastructure**, **1.2 Design system/application shell**, **1.3 Authentication**, **1.4 Tenancy/onboarding** and **1.5 Roles, permissions and teams**.
- Active milestone: **1.6 — Settings and audit**, authorized and in progress. ADR 0006/plans 1.6A–D define execution; the verification table below remains the completed 1.5 baseline until final acceptance. Phase 1 release validation remains 1.7.
- **CRM features remain pending.** No Phase 2 work, deployment, remote push or paid resource was started.
- Working name: `crm-platform`; brand/domain/remote repository remain undecided.
- Local branch: `feat/settings-audit`.
- Source: [shared planning conversation](https://chatgpt.com/share/6b082f46-d708-83e8-a94a-206a6405e680), preserved in [MASTER_SPEC.md](MASTER_SPEC.md).

## Completed functionality

- React/Vite and NestJS modular monolith, pnpm/Turborepo, strict TypeScript, shared Zod contracts/UI, PostgreSQL/Prisma compound tenant constraints, Redis, safe diagnostics/logging and local Swagger.
- Semantic tokens, self-hosted Geist, light/dark/system themes, responsive navigation, keyboard command menu, Interface kit and recovery states.
- Real registration/verification/resend, login/logout, password recovery, Argon2id, hashed opaque cookie credentials, rotation, absolute/idle expiry, revocation, exact-Origin/session-CSRF, Redis throttling and encrypted durable SMTP outbox.
- Protected account security with actual sessions, revoke/revoke-others, password confirmation, cross-tab sign-out and private-cache clearing.
- Atomic retry-safe workspace creation, searchable/paginated membership directory, two-step onboarding, session-local selection, membership-derived tenant guard, scoped summaries and cache/cross-tab isolation.
- Five organization-owned default roles with eleven consumed database-backed permissions. Explicit backend guards, fresh grant checks in repositories/transactions, central assignment hierarchy, destination-grant containment and concurrent last-owner protection.
- Searched/paged members, eligible role changes and membership removal with scoped team/invitation/selection cleanup. Account sessions and other workspaces remain available.
- Real seven-day email invitations, resend rotation, revoke, matching verified recipient inspection/acceptance, single consumption and existing-role preservation. Scoped encrypted mail jobs recheck generation/current inviter authority before SMTP.
- Team search/paging, create/edit/delete, details and existing-member assignment/removal. Teams confer no permissions.
- Integrated Members, Teams, team details and fixed Roles reference; shared permission-aware sidebar/command navigation, real forms/confirmations/retries and passive live access refresh.

## Verification executed for milestone 1.5

Node **24.22.0**, pnpm **12.23.0**, installed Prisma **7.10.1**. These are local results; remote CI has not run.

| Check                                | Result                                                                                                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frozen offline installation          | Passed using the existing local pnpm cache; lockfile unchanged and no new dependency.                                                                                    |
| Prisma generation/validation         | Passed.                                                                                                                                                                  |
| `pnpm db:migrate`                    | Three additive 1.5 migrations applied to the application DB without reset; the isolated test DB is also current, seven migrations total.                                 |
| `pnpm lint` / `pnpm typecheck`       | Passed across the workspace.                                                                                                                                             |
| `pnpm test`                          | **39 passed**: 21 API/HTTP/security and 18 web tests.                                                                                                                    |
| `pnpm test:integration`              | **51 passed** on real PostgreSQL: 22 collaboration, 13 organization boundary, 9 auth/HTTP and 7 tenant-constraint scenarios.                                             |
| Randomized collaboration integration | **22 passed**, seed 1505; independent scenario fixtures.                                                                                                                 |
| `pnpm build`                         | API, web, contracts and UI passed; no large-chunk warning.                                                                                                               |
| `pnpm test:e2e`                      | **94 passed**, desktop/mobile Chromium with Vite development and compiled API.                                                                                           |
| `pnpm test:e2e:preview`              | **Same 94 passed**, actual production web assets and compiled API.                                                                                                       |
| Full-workspace dependency audit      | **Zero advisories**.                                                                                                                                                     |
| Accessibility/visual review          | Tested axe WCAG A/AA rules, both themes, keyboard/focus/Escape, 320px reflow, contained table scrolling and desktop/mobile screenshots.                                  |
| Fixture safety                       | Owner fixture rejects application databases and unrelated emails before connecting; generated accounts participate in scoped teardown.                                   |
| Actual `pnpm dev` smoke              | Web/readiness/anonymous session 200; all seven collaboration reads reject anonymous requests with 401/no-store; invitation inspection without CSRF returns 403/no-store. |
| Generated OpenAPI                    | All **19 collaboration operations** have declared cookie authentication; all mutations document required CSRF headers.                                                   |

This is **90 unit/HTTP/database checks**, plus **94 browser cases in each of two web modes**. The randomized run repeats the 22 collaboration scenarios. Real local PostgreSQL/Redis/Mailpit back account, invitation and workspace journeys. Intentional network/bundle failures exercise recovery and emit expected diagnostics.

The first full browser run passed 91 cases and hit the real registration quota in three late setups. Collaboration owners now use guarded CLI-only test fixtures, then actual UI sign-in/workspace creation; auth and invitee signup still use real registration/verification/mail. Production throttles and routes were preserved. A subsequent full run passed in each mode.

Temporary development/compiled/browser servers have been stopped; application ports 4100/5174 have no listeners. Local PostgreSQL/Redis/Mailpit remain healthy. Test cleanup removes only generated records from its own scenario/run.

Final `pnpm format:check`, `git diff --check` and relative Markdown link checks across all 36 documentation files passed.

## Review and handoff

[Authorization](AUTHORIZATION.md), [Authorization review](AUTHORIZATION_REVIEW.md), [ADR 0005](adr/0005-authorization-collaboration.md) and the [1.5 summary](../.planning/plans/01-05-SUMMARY.md) document mappings, endpoints, assignment/owner safeguards, invitation/job lifecycle, team semantics and browser refresh limits.

Implementation commits: plan/ADR `497fa69`; permissions `1a0a772`; members/ownership `75d4475`; invitations/scoped mail `0d9af27`; teams API `f039118`; members/acceptance UI `7786e42`; teams/roles/navigation `2ead1ee`; independent security regressions `7533afd`. Final documentation is committed separately.

Review adjustments include fail-closed metadata, transaction-time session/grant checks, owner concurrency tests, invitation generation scope and current inviter checks, sequential PostgreSQL transaction relation reads, independent integration fixtures, permission-change dialog closure and mobile table/picker fixes. No unresolved critical/high finding was identified in this focused review; this is not complete production-release validation.

## Remaining scope and limits

- **1.6:** profile/workspace settings editing, preferences, audit writes/searchable history and complete workspace-home/checklist expansion.
- **1.7:** full Phase 1 release/readiness acceptance.
- Member and Viewer intentionally share current read grants until CRM permissions have real consumers. Default role definitions are fixed; custom-role editing is not exposed.
- API authorization is immediate. Other accounts' open pages refresh permissions on focus or the next passive sixty-second check.
- SMTP preflight cannot recall accepted email; concurrent changes can deliver an unusable link, but acceptance rechecks current authority. Delivery retries remain at least once.
- RLS, retention/cleanup, queue monitoring, backup/restore and measured search scaling need separate strategies.
- Production HTTPS/proxy/SMTP behavior, deployed security, manual VoiceOver/NVDA and native browser zoom remain unverified.
- CRM, billing, AI, OAuth/MFA/passkeys, remote push, deployment and paid resources remain outside this milestone.

## Continuation

1. Use Node 24, then `pnpm env:setup`, `pnpm infra:up`, `pnpm db:generate`, `pnpm db:migrate` and `pnpm dev`.
2. Register and verify through local Mailpit, create/select a workspace, then use permitted Members/Teams/Roles destinations. Invitees use their matching verified email; reopen the original email after losing transient link context.
3. Next is **1.6 — Settings and audit**, when requested. Preserve compound tenant constraints, current grant enforcement, account→organization lock order, Origin/CSRF, passive idle rules and scoped cache cancellation. Run root verification scripts sequentially.
4. Keep CRM pending. Phase 2 requires explicit user approval.

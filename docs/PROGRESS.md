# Progress

Updated: 2026-12-01 (Asia/Kolkata). Historical milestone verification below was recorded on 2026-11-27; publication checks are recorded separately.

## Current state

- Phase: **1 — SaaS foundation, in progress**.
- Completed locally: **1.1–1.5**.
- Active: **1.6 — Settings and audit**, implementation delivered; final acceptance in progress. Phase 1 release validation is 1.7.
- **CRM remains pending.** No Phase 2, deployment or paid resource was started. GitHub publication was separately authorized on 2026-12-01.
- Working name: `crm-platform`; brand/domain remain undecided. Repository: [Nitish27/crm-platform](https://github.com/Nitish27/crm-platform).
- Local branch: `feat/settings-audit`.
- Source: [shared planning conversation](https://chatgpt.com/share/6b082f46-d708-83e8-a94a-206a6405e680), preserved in [MASTER_SPEC.md](MASTER_SPEC.md).

## Implemented functionality

The repository retains the React/Vite + NestJS/Prisma/PostgreSQL modular monolith, strict contracts/UI, semantic tokens, responsive shell, real verified opaque-session authentication, encrypted SMTP outbox, tenancy/onboarding, five default roles, invitations, member administration and teams. CRM/billing/AI are outside Phase 1.

Milestone 1.6 adds:

- Display-name editing with verified email read-only; account regional/notification preferences and explicit saved appearance defaults. Immediate anonymous/device appearance and security/session flows remain integrated.
- Workspace General identity/regional settings, thirteen consumed permissions and Owner/Admin organization.update/audit.read backfill. Independent settings revisions, safe stale/slug conflicts, same-scope draft retention and explicit successful reload before discard.
- Real recipient-owned team assignment notifications, effective future-alert opt-out, bounded/passive reads, idempotent acknowledgement and workspace-aware team opening. Mandatory account/invitation mail is unaffected.
- Transactional, closed audit actions/metadata and account/workspace XOR scopes. Safe snapshots, rollback on audit failure, no duplicate semantic no-ops/replays, scoped search/action/date/cursor readers and sanitized presentation.
- Grouped settings, personal/workspace history, permission-aware navigation and actual home counts/people, authorized max-five activity, quick actions and persisted optional checklist skip/restore. Regional formatting has real consumers.
- Original form revisions survive refetch; failed saves/reloads retain drafts. Actual account/workspace/grant changes discard obsolete state. Delayed appearance acknowledgements cannot populate another account's cache. No identity/token browser persistence.

## Verification for milestone 1.6

Node **24.22.0**, pnpm **12.23.0**, installed Prisma **7.10.1**. Local evidence; remote CI has not run.

| Check                                           | Result                                                                                                                                                     |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frozen offline installation                     | Passed using existing pnpm cache; lockfile unchanged; no new dependency.                                                                                   |
| Prisma generation/validation                    | Passed.                                                                                                                                                    |
| Application/test migrations                     | Five additive 1.6 migrations applied without reset; both databases current at twelve migrations.                                                           |
| Lint / typecheck                                | Passed across the workspace.                                                                                                                               |
| Unit/HTTP                                       | **41 passed**: 23 API, 18 web.                                                                                                                             |
| Real PostgreSQL integration                     | **84 passed**, nine suites: 51 previous boundary scenarios plus 11 settings, 4 notification, 3 home, 10 audit writer and 5 audit reader/home cases.        |
| Build                                           | API/web/contracts/UI passed; no large-chunk warning.                                                                                                       |
| New focused browser scenarios                   | **18 passed**, desktop/mobile: real settings, revision/network recovery, scope/account switches, notifications, audit/home, formatting and accessibility.  |
| Full development browser suite                  | **112 passed**, desktop/mobile Chromium with Vite development and compiled API.                                                                            |
| Full production-preview browser suite           | Pending.                                                                                                                                                   |
| Dependency audit                                | Pending.                                                                                                                                                   |
| Accessibility/visual review                     | Automated axe, keyboard/portal focus/Escape, themes, named contained table scroll and 320px reflow pass in targeted tests. Final screenshots under review. |
| Actual pnpm dev / OpenAPI smoke                 | Pending.                                                                                                                                                   |
| Formatting/whitespace/local documentation links | Passed for publication.                                                                                                                                    |

Integration and browser workers run sequentially against the validated `_test` database. Fixtures clean only their generated IDs/run. Intentional network/bundle failure tests emit expected recovery diagnostics. The first full development run passed 110 cases; two old onboarding assertions ambiguously matched setup and activity. They now explicitly target the setup region; the complete development retry passed all 112 cases. Screenshot review also tightened home card layout.

## Review and handoff

[Settings and audit](SETTINGS_AUDIT.md), [review](SETTINGS_AUDIT_REVIEW.md), [ADR 0006](adr/0006-settings-audit.md) and [1.6 summary](../.planning/plans/01-06-SUMMARY.md) document revisions/defaults, actual optional alerts, audit coverage/privacy and home semantics. Existing [Authentication](AUTHENTICATION.md), [Tenancy](TENANCY.md) and [Authorization](AUTHORIZATION.md) remain authoritative for their boundaries.

Implementation commits: plans/ADR `4ccf940`; settings/revisions `34d74e3`; notifications/home API `b041f64`; atomic audit events `3674af0`; scoped readers/home activity `faf19c7`; interfaces/browser regressions `892e76c`. Home review `67e38ae` and narrow-header/save-acknowledgement review `246f3af`; final documentation handoff follows.

Review corrections include runtime scope XOR, useful audit filter feedback, failed-reload draft preservation, account-bound late acknowledgements, same-scope General draft retention and grant-keyed home queries. No unresolved critical/high finding was identified in this focused review; production release acceptance remains separate.

## Remaining scope and limits

- **1.6:** final acceptance checks and committed documentation handoff in progress.
- **1.7:** full Phase 1 release/readiness acceptance remains pending.
- No custom-role editor, identity email-change, avatar-upload or unused notification channels. Member/Viewer retain the same current read grants until CRM has real consumers.
- API authorization is immediate; other accounts' views refresh grants on focus/next passive sixty-second check. SMTP preflight cannot recall already accepted email; acceptance independently rechecks authority.
- Retention/archive, privileged audit storage controls, RLS, queue monitoring/cleanup, backup/restore and measured large-data search scaling require separate strategies.
- Production TLS/proxy/cookies/SMTP, deployed security, manual native screen-reader and zoom validation remain unverified.
- CRM, billing, AI, OAuth/MFA/passkeys, deployment and paid resources remain outside this milestone. Git publication follows the separate user authorization.

## Continuation

1. Use Node 24, then `pnpm env:setup`, `pnpm infra:up`, `pnpm db:generate`, `pnpm db:migrate` and `pnpm dev`.
2. Register/verify through Mailpit or sign in to an existing local account, select a workspace, and open Profile/Preferences/General, actual notifications and permitted audit history. No demo credentials exist.
3. Finish current 1.6 acceptance before marking it complete. Next is **1.7 — Release validation**, when requested.
4. Keep CRM pending. Phase 2 requires explicit user approval.

## Git publication — 2026-12-01

The user authorized publishing this CRM project to `git@github.com:Nitish27/crm-platform.git`. The repository was empty when inspected. The current `feat/settings-audit` branch preserves the existing implementation history; new commits use repository-local `Nitish27 <Nthakur1990@gmail.com>` identity. Environment files, generated clients, dependencies and test/build artifacts remain ignored.

Publication checks passed: lint, typecheck, **41 unit/HTTP tests** (23 API, 18 web), build, formatting, whitespace and relative documentation links. Credential-pattern scans found no matches in the publishable files or 607 historical file versions. Database/browser acceptance was not rerun for this publication; milestone 1.6 final acceptance remains pending. Publishing the implementation does not mark release validation complete.

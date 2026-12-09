# Progress

Updated 2026-12-01 (Asia/Kolkata).

## Current state

- Phase **1 — SaaS foundation** has passed local release validation, including milestones **1.1–1.7**.
- **CRM remains pending.** No Phase 2, deployment or paid resource was started. GitHub publication was separately authorized on 2026-12-01.
- Working name: `crm-platform`; brand/domain remain undecided. Repository: [Nitish27/crm-platform](https://github.com/Nitish27/crm-platform).
- Local release validation branch is `feat/phase1-release-validation`.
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

## Verification for milestones 1.6 and 1.7

[Phase 1 release validation](RELEASE_VALIDATION.md) records the local check results, the exact hosted CI baseline, and the remaining production checks.

- Frozen installation, lint, formatting, type checks, Prisma validation and production builds passed.
- The published baseline passed **112 browser cases in each of development and production preview**. Checks exercised desktop and mobile Chromium, keyboard navigation, both themes, and narrow and tablet layouts.
- All **12 migrations** applied on a fresh database. The existing local database was current, and redeploying the migrations applied zero changes.
- The final dependency update cleared the two registry advisories. **41 unit/HTTP** and **84 real database integration** cases passed again. Patched build outputs matched the baseline byte for byte, and all **26 focused production preview cases** passed on the patched workspace.
- Development smoke verified readiness, the sign-in page, the same-origin API proxy, and all **13 Settings and Audit OpenAPI operations**. Six anonymous reads returned 401 and seven requests without CSRF proof returned 403.

## Review and handoff

[Settings and audit](SETTINGS_AUDIT.md), [review](SETTINGS_AUDIT_REVIEW.md), [ADR 0006](adr/0006-settings-audit.md) and [1.6 summary](../.planning/plans/01-06-SUMMARY.md) document revisions/defaults, actual optional alerts, audit coverage/privacy and home semantics. Existing [Authentication](AUTHENTICATION.md), [Tenancy](TENANCY.md) and [Authorization](AUTHORIZATION.md) remain authoritative for their boundaries.

Implementation commits: plans/ADR `4efd4f8`; settings/revisions `0ef6313`; notifications/home API `3095a2c`; atomic audit events `74c0cff`; scoped readers/home activity `085c917`; interfaces/browser regressions `b7a0447`. Home review `489b736` and narrow-header/save-acknowledgement review `f61dfb8`; Final local acceptance is recorded in the release validation report.

Review corrections include runtime scope XOR, useful audit filter feedback, failed-reload draft preservation, account-bound late acknowledgements, same-scope General draft retention and grant-keyed home queries. No unresolved critical/high finding was identified in this focused review; production release acceptance remains separate.

## Remaining scope and limits

- No custom-role editor, identity email-change, avatar-upload or unused notification channels. Member/Viewer retain the same current read grants until CRM has real consumers.
- API authorization is immediate; other accounts' views refresh grants on focus/next passive sixty-second check. SMTP preflight cannot recall already accepted email; acceptance independently rechecks authority.
- Retention/archive, privileged audit storage controls, RLS, queue monitoring/cleanup, backup/restore and measured large-data search scaling require separate strategies.
- Production TLS/proxy/cookies/SMTP, deployed security, manual native screen-reader and zoom validation remain unverified.
- CRM, billing, AI, OAuth/MFA/passkeys, deployment and paid resources remain outside this milestone. Git publication follows the separate user authorization.

## Continuation

1. Use Node 24, then `pnpm env:setup`, `pnpm infra:up`, `pnpm db:generate`, `pnpm db:migrate` and `pnpm dev`.
2. Register/verify through Mailpit or sign in to an existing local account, select a workspace, and open Profile/Preferences/General, actual notifications and permitted audit history. No demo credentials exist.
3. Review the [remaining production checks](RELEASE_VALIDATION.md#production-checks-still-to-schedule).
4. The next feature milestone is **Phase 2 — Core CRM**, pending explicit authorization.

## Git publication — 2026-12-01

The user authorized publishing this CRM project to `git@github.com:Nitish27/crm-platform.git`. The repository was empty when inspected. The current `feat/settings-audit` branch preserves the implementation history. All commits use repository-local `Nitish27 <Nthakur1990@gmail.com>` identity. Environment files, generated clients, dependencies and test/build artifacts remain ignored.

Publication checks passed: lint, typecheck, **41 unit/HTTP tests** (23 API, 18 web), build, formatting, whitespace and relative documentation links. Credential-pattern scans found no matches in the publishable files or 607 historical file versions. The full milestone acceptance ran afterward and is recorded in the release validation report.

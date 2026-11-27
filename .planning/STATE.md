# Execution state

Active milestone **1.6 — Settings and audit**, authorized and in progress on `feat/settings-audit`. ADR 0006 and plans 1.6A–D define implementation and acceptance. The entries below are the completed 1.5 baseline until final 1.6 verification. CRM remains pending.

Plan 1.6A task 1 is implemented: strict account/profile/preferences/appearance-default APIs, workspace General read/update, revision conflicts and Owner/Admin organization.update/audit.read backfill. New settings tests pass **11 scenarios**; full integration **62**, unit/HTTP **39**, schema/lint/types pass. Migrations 006/007 applied only to the isolated test DB so far. Notification/checklist/home, audit coverage/readers, frontend and final acceptance remain.

Plan 1.6A task 2 is also implemented: recipient-owned team notifications with effective opt-out, bounded/passive reads and idempotent acknowledgement; actual home counts/people and per-membership optional checklist skip/restore. **4 notification + 3 home** cases pass; full integration **69**, unit/HTTP **39**, lint/types pass. Migrations 008/009 are test-DB-only so far. Audit activity integrates in 1.6B; frontend and final acceptance remain.

Plan 1.6B task 1 is implemented: closed action/metadata writer, exclusive account/workspace scopes, actor/resource snapshots and transactional events for settings, checklist, workspaces, members, invitations, teams and successful account/security lifecycle actions. **10 audit scenarios**, including injected persistence-failure rollback, pass; full integration **79**, unit/HTTP **41**, lint/types pass. Migration 010 is applied only to test DB. Protected readers/home activity (1.6B2), interfaces (1.6C) and full acceptance/docs (1.6D) remain.

Plan 1.6B task 2 is implemented: permission-scoped workspace/account history, safe view-ready events, bounded filters/cursors and at most five authorized home events. **5 reader/home scenarios**, full integration **84**, unit/HTTP **41**, lint/types pass. Frontend 1.6C and final acceptance remain.

Plan 1.6C is implemented: real personal/General settings and explicit appearance defaults, grouped navigation, recipient notifications, audit filters/pages and actual home/checklist/people/activity. **18 new desktop/mobile browser cases** pass, including two-tab revision conflicts, failed-reload draft preservation, actual workspace changes, late appearance acknowledgements after account switching, notification opt-out/read/open, formatting, axe/themes/focus/320px reflow. Lint/types pass. Full 1.6D acceptance/docs remain.

- Current phase: **1 — SaaS foundation**, still in progress.
- Completed locally: **1.1–1.5**, including roles, permissions, invitations, member administration and teams. Plans 1.5A–D are delivered.
- Branch: `feat/roles-permissions-teams`. Handoff: [Progress](../docs/PROGRESS.md), [Authorization](../docs/AUTHORIZATION.md), [Authorization review](../docs/AUTHORIZATION_REVIEW.md), ADR 0005 and [1.5 summary](plans/01-05-SUMMARY.md).
- Verification: **39 unit/HTTP tests**, **51 database integration cases**, **94 desktop/mobile browser cases in each of development and production-preview modes**; all pass. The 22 collaboration integration cases also pass randomized with seed 1505.
- Frozen offline install, schema validation, three additive migrations applied without reset, lint/types/build, zero-advisory audit, tested accessibility/screenshots and actual development startup/OpenAPI smoke passed. Formatting, whitespace and relative documentation links also pass.
- Temporary application/browser servers stopped; PostgreSQL/Redis/Mailpit remain healthy. Test runners require isolated decoded `_test` databases and remove only their own records.
- Next: **1.6 — Settings and audit**, when requested. Profile/workspace settings, preferences, audit writes/history and complete home/checklist remain. Phase 1 release validation is 1.7.
- **CRM remains pending.** No Phase 2, deployment, remote push or paid resource was started.
- Preserve membership-derived context and permission-scoped queries; recheck active session/current grants under acting-account→organization locks. Keep central assignment/last-owner rules, compound constraints, invitation job generation scope, verified recipient identity and current inviter checks.
- Teams never grant permissions; server selection is preference only. Permission-aware UI is presentation only. Keep tokens/identity out of browser persistence, passive access refresh, scoped cache cancellation and notification-only cross-tab signals.
- Run root checks sequentially; Prisma generation/shared clean builds race if run together. Never rebuild shared dependencies during browser suites. Integration and browser workers must not overlap on the shared test database.
- External decisions: brand/domain, remote repository, production hosting/provider budget. Production TLS/proxy/SMTP, backup/restore, retention/queue maintenance, RLS and manual screen-reader/zoom validation remain unverified.

# Execution state

Active milestone **1.5 — Roles, permissions and teams**, authorized and in progress on `feat/roles-permissions-teams`. Plans 1.5A/B backend tasks are committed: `1a0a772` permissions, `75d4475` members/ownership, `0d9af27` invitations and `f039118` teams. Current checks: **36 unit/HTTP tests and 48 database integration cases**, lint/types passing. Plans 1.5C interfaces and 1.5D full acceptance/handoff remain. Read ADR 0005 and plans 1.5A–D. CRM remains pending.

## Completed 1.4 baseline (historical)

- Current phase: 1, SaaS foundation; phase as a whole remains in progress.
- Completed plans: `plans/01-01-PLAN.md` (repository/infrastructure), `plans/01-02-PLAN.md` (design system/shell), `plans/01-03-PLAN.md` (authentication), and `plans/01-04-PLAN.md` (tenancy/onboarding). Locally verified.
- Milestone 1.4 adds atomic retry-safe organization/Owner/settings creation, membership-derived tenant context, scoped reads, bounded/searchable directory, session-local switching, two-step onboarding, real initial workspace home and cache/cross-tab isolation.
- Verification: 34 API/web unit/HTTP tests, 28 real PostgreSQL integration cases and 78 desktop/mobile browser cases passing in each of development and production-preview modes. Frozen offline install, lint/types/build, schema/additive migrations, zero-advisory dependency scan, tested automated accessibility/screenshots, formatting/whitespace and real development startup passed.
- Stable branch: `feat/tenancy-onboarding`. Handoff: `docs/PROGRESS.md`, `docs/TENANCY.md`, `docs/TENANCY_REVIEW.md`, ADR 0004 and `plans/01-04-SUMMARY.md`.
- Temporary application/browser servers stopped. Local PostgreSQL/Redis/Mailpit remain running. Test runners require isolated `_test` databases; cleanup removes only generated records from its own run.
- Next: **1.5 — Roles, permissions and teams**, when requested. Only necessary Owner bootstrap exists; full permissions, invitation/member/team administration and last-owner rules remain pending.
- Preserve `organizationId`, membership-derived context, repository predicates, compound constraints, Origin/CSRF, passive idle rules, scoped keys and cancellation on context/auth changes. Selected organization never grants access.
- Pending: 1.5–1.7, complete settings/audit/home, CRM and later phases. No deployment, paid resource or remote push occurred. Phase 2 requires explicit user approval.
- External decisions: brand/domain, remote repository and production hosting/provider budget. Production transport/SMTP, backup/restore and manual screen-reader checks remain unverified.

# Milestone 1.6 — Settings and audit

Status: locally accepted on 2026-12-01. The implementation is on `feat/settings-audit`, and the final checks are recorded on `feat/phase1-release-validation`. Core CRM remains pending.

## Delivered

Plans 1.6A–C implement profile/preferences/explicit appearance defaults, permission-scoped General, real optional team notifications, current recipient ownership, actual home/checklist, atomic safe account/workspace audit writes and bounded searchable history. Default roles now consume thirteen permissions. All work preserves opaque sessions, exact-Origin/CSRF, account→organization locks, repeated current grants and compound tenant constraints.

The frontend integrates grouped settings and real actions, revision conflicts with preserved drafts, notification read/open, personal/workspace activity, regional timestamps and permission-aware home/navigation. General survives same-scope refreshes while real scope/grant changes discard drafts. A late appearance response cannot populate a new account. No identity/credential state is persisted in the browser.

## Verification

- Frozen offline installation, Prisma validation, five additive application/test migrations (twelve total), lint/types and build pass.
- **41 unit/HTTP tests** (23 API, 18 web).
- **84 integration cases** (51 baseline plus 33 settings/notification/home/audit cases), including real rollback and adverse permission/session/scope/constraint scenarios.
- **18 targeted desktop/mobile browser cases**, with real database/API/mail consumers, stale/network/account/scope transitions, axe/themes/focus/320px reflow.
- Both complete baseline browser modes passed **112 cases**. The final dependency audit reported zero advisories. Development startup and all **13 Settings and Audit OpenAPI operations** passed smoke verification. [Phase 1 release validation](../../docs/RELEASE_VALIDATION.md)

## Decisions and limits

[ADR 0006](../../docs/adr/0006-settings-audit.md), [guide](../../docs/SETTINGS_AUDIT.md) and [review](../../docs/SETTINGS_AUDIT_REVIEW.md) document counter/default behavior, notification opt-out and essential mail, audit coverage/sanitization/retention and checklist semantics. Audit writes are application-append-only, not WORM against database administrators. Retention, queue/backup monitoring, search scaling, deployed transport and manual screen-reader/zoom remain release work.

Commits: plan `4efd4f8`, settings `0ef6313`, notification/home `3095a2c`, writer `74c0cff`, reader `085c917`, interfaces `b7a0447`; home review `489b736`, narrow-header/save-acknowledgement review `f61dfb8`; the local acceptance is documented in the release validation report. No direct package was added. No database reset, deployment, paid resource or CRM implementation occurred. Git publication was separately authorized on 2026-12-01 to `git@github.com:Nitish27/crm-platform.git`.

## Continue

**1.7 — Release validation** is complete locally. Preserve current boundaries and fixture safety; run root checks sequentially and never overlap integration/browser mail workers or rebuild shared dependencies during browser runs. Keep Phase 2 CRM pending until explicitly authorized.

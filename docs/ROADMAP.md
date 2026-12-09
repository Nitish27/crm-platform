# Roadmap

The complete product scope and acceptance scenarios are in [MASTER_SPEC.md](MASTER_SPEC.md). Only Phase 1 is authorized for implementation. A checked box requires integrated behavior and verification, not just a screen or schema.

## Phase 1 — SaaS foundation

- [x] **1.1 Repository and infrastructure:** pnpm/Turbo, React/Vite, NestJS, strict TypeScript, formatting/linting, PostgreSQL/Redis/Mailpit, environment validation, initial migration, health/readiness, CI configuration, product/architecture docs. Locally verified and exercised by GitHub Actions.
- [x] **1.2 Design system and application shell:** shared semantic tokens and Radix-based components, self-hosted typography, persistent light/dark/system preference, collapsible/mobile navigation, headers, command palette, reusable auth layout, and loading/empty/error/success patterns. Locally verified on development and production web builds. Account/organization actions remain in their backend milestones.
- [x] **1.3 Authentication:** real registration/verification/resend, login/logout, password recovery, Argon2id and Unicode password policy, opaque cookie sessions with rotation/expiry/revocation, CSRF/Redis throttling, protected account security and session controls, encrypted durable local SMTP delivery, and API/browser tests. Locally verified against development and built web assets; production deployment remains pending.
- [x] **1.4 Tenancy and onboarding:** atomic retry-safe organization/Owner/settings creation, membership-derived context, scoped reads, searchable/paginated directory, session-local switching, two-step onboarding, real initial workspace summary, cache/cross-tab isolation and adversarial access tests. Locally verified in development and production-preview modes. Authorization and settings build on this in 1.5–1.6.
- [x] **1.5 Authorization and teams:** five default roles and database-backed permissions, explicit backend guards, verified email invitation lifecycle and scoped delivery, member roles/removal, concurrent last-owner protection, real team management, permission-aware navigation and privilege/tenant/session regressions. Locally verified with 39 unit/HTTP checks, 51 integration cases and 94 browser cases in each web mode. Settings and audit build on these grants in 1.6.
- [x] **1.6 Settings and audit:** profile, preferences, appearance defaults, workspace General, recipient notifications, searchable audit history, and a real home and setup checklist. Verified on desktop and mobile.
- [x] **1.7 Release validation:** unit/integration/end-to-end checks, clean migrations and setup, security and dependency review, keyboard/accessibility/theme/reflow checks, and production builds. [Local release evidence and remaining production checks](RELEASE_VALIDATION.md).

Phase 1 acceptance requires a user to register, verify, sign in, create a workspace, invite another user, assign appropriate permissions, manage teams, switch organizations, update settings, manage sessions, and see relevant audit history. Unauthorized, cross-tenant, owner-lockout, and privilege-escalation attempts must fail.

## Phase 2 — Core CRM

Leads, contacts, companies, deals, pipelines/stages, kanban, activities/tasks, notes/tags/files, ownership and relationships, custom fields/views, search/filtering, bulk operations, CSV import/export, activity timelines, duplicate detection/merging.

## Phase 3 — Sales intelligence, automation, commercialization

Reports/dashboards, revenue and forecasting, targets, visual workflows and execution engine, schedules/retries, email/calendar integrations, templates/webhooks, billing/plans/trials/entitlements/usage limits, platform administration.

## Phase 4 — AI-native CRM

Lead scoring, email assistance, conversation/meeting summaries, next actions, natural-language search/reports, deal risk, controlled agents and MCP, human approval, tenant-aware retrieval, prompt-injection defenses, metering, evaluation, observability.

## Phase 5 — Enterprise and ecosystem

SSO/SAML/SCIM, enterprise roles/audit/security, public APIs, marketplace, custom objects, advanced reporting, customer support and marketing, localization, regional hosting/retention, scalability improvements.

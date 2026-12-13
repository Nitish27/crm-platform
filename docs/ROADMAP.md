# Roadmap

The complete product scope and acceptance scenarios are in [MASTER_SPEC.md](MASTER_SPEC.md). Core CRM began after Phase 1 passed local release validation. Checked milestones have integrated behavior and verification.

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

- [x] **2.1 Contacts and Companies.** Workspace directories, search and pagination, record editing, same-workspace links, permission-aware actions and audit history. [CRM directory](CRM_DIRECTORY.md)
- [x] **2.2 Leads and record ownership.** Searchable lead lifecycle, workspace assignment and qualified conversion into contacts and companies. [Leads and ownership](LEADS.md)
- [x] **2.3 Deals and pipelines.** Custom stages, deal relationships and ownership, and an interactive Kanban board. [Deals and pipelines](DEALS_PIPELINES.md)
- [x] **2.4 Activities.** Record timelines, workspace activities, My Tasks, notes, tags, and file uploads and downloads. [Activities](ACTIVITIES.md)
- [x] **2.5 Directory extensions.** Typed fields, personal saved views, cross-record search, table filters and columns, bulk tagging and assignment, CSV import and export, and duplicate review and merging. [Directory extensions](DIRECTORY_EXTENSIONS.md)

## Phase 3 — Sales intelligence, automation, commercialization

- [x] **3.1 Sales intelligence.** Monthly revenue, win rate, stage-weighted forecasts, pipeline reports, and workspace sales targets by currency. [Sales dashboard](SALES_INTELLIGENCE.md)
- [x] **3.2 Workflow automation.** Visual builder, lead and deal triggers, one-time scheduling, conditions, delays, approvals, assignment and task actions, run history, and retries. [Workflow automation](WORKFLOW_AUTOMATION.md)
- [x] **3.3 Integrations and reporting.** Templated SMTP delivery, meeting calendars with iCalendar export, signed workflow webhooks, pinned dashboards, conversion and team reporting, lead source and activity reports, scheduled snapshots, and CSV exports. [Integrations and reporting](INTEGRATIONS_REPORTING.md)
- [x] **3.4 Commercialization.** Free and Pro plans, trials, Stripe-hosted monthly and annual subscriptions, invoice history, entitlements, and usage limits. [Billing](BILLING.md)
- [x] **3.5 Platform administration.** Operator access, workspace inventory and suspension, queue oversight, report and webhook pauses, billing support, and audit history. [Platform administration](PLATFORM_ADMINISTRATION.md)

## Phase 4 — AI-native CRM

- [x] **4.1 AI Lead Scoring.** Workspace-trained scoring, readiness and explanations, saved scores, and revision-aware refresh. [AI lead scoring](AI_LEAD_SCORING.md)
- [x] **4.2 AI Email Assistant.** Workspace-enabled drafting, editable review, approved sending, and delivery history. [AI email assistant](AI_EMAIL_ASSISTANT.md)
- [x] **4.3 AI Conversation Summaries.** Workspace-enabled text summarization, editable review, and approved timeline notes. [AI conversation summaries](AI_CONVERSATION_SUMMARIES.md)
- [x] **4.4 AI Meeting Intelligence.** Audio transcription, editable transcripts and recaps, and approved Calendar records. [AI meeting intelligence](AI_MEETING_INTELLIGENCE.md)
- [x] **4.5 AI Sales Recommendations.** Ranked follow-ups for open deals, CRM evidence, and editable follow-up tasks on the selected deal. [AI sales recommendations](AI_SALES_RECOMMENDATIONS.md)
- [x] **4.6 Natural Language CRM Search.** Plain-language record search in Directory, visible interpreted filters, and permission-scoped links to matching records. [Natural language CRM search](NATURAL_LANGUAGE_CRM_SEARCH.md)
- [x] **4.7 AI-Generated Reports.** Plain-language report drafts with live workspace data and the existing save, dashboard, schedule, and CSV workflow. [AI-generated reports](AI_GENERATED_REPORTS.md)
- [x] **4.8 Deal Risk Analysis.** Live risk levels and supporting evidence on open deals, with optional AI prioritization. [Deal risk analysis](DEAL_RISK_ANALYSIS.md)
- [x] **4.9 Intelligent Workflow Automation.** Plain-language CRM workflow drafts, permission-scoped triggers and actions, and review in the existing builder. [Intelligent workflow automation](INTELLIGENT_WORKFLOW_AUTOMATION.md)
- [x] **4.10 Agentic AI Architecture.** Workspace-scoped planning and bounded read-only tools, with record and report evidence in the CRM assistant. [CRM assistant](CRM_ASSISTANT.md)
- [x] **4.11 MCP Integrations.** OAuth-protected CRM search and reporting, workspace connection approval and revocation, and an approved support ticket lookup in the CRM assistant. [MCP integrations](MCP_INTEGRATIONS.md)

Subsequent scope includes controlled tool execution, human approval, tenant-aware retrieval, prompt-injection defenses, metering, evaluation, and observability.

## Phase 5 — Enterprise and ecosystem

SSO/SAML/SCIM, enterprise roles/audit/security, public APIs, marketplace, custom objects, advanced reporting, customer support and marketing, localization, regional hosting/retention, scalability improvements.

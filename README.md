# CRM Platform

A new multi-tenant SaaS CRM for small businesses and B2B teams. `crm-platform` is a working name; brand and domain are undecided.

The SaaS foundation passed local release validation, including authentication, workspace onboarding, roles, teams, settings and audit. Core CRM includes leads, contacts, companies, record ownership, lead conversion, deals, customizable pipelines, activities, and an advanced CRM directory. [Release validation](docs/RELEASE_VALIDATION.md) · [CRM directory guide](docs/CRM_DIRECTORY.md)

Repository: [Nitish27/crm-platform](https://github.com/Nitish27/crm-platform).

## Quick start

Prerequisites: Node 24.15+, pnpm 12, and a running Docker engine.

```bash
pnpm env:setup
pnpm install && pnpm infra:up
pnpm db:generate && pnpm db:migrate && pnpm dev
```

Open <http://localhost:5174>. API liveness: <http://127.0.0.1:4100/api/v1/health/live>. Local API reference: <http://127.0.0.1:4100/api/docs>. Mailpit: <http://localhost:58025>.

Available pages: [Overview](http://localhost:5174/), [Appearance](http://localhost:5174/settings/appearance), and [Interface kit](http://localhost:5174/design-system). Use **Cmd+K / Ctrl+K** to find a page or record, or to create one. Theme and sidebar choices persist on this device.

Create an account at [Sign up](http://localhost:5174/sign-up), open its verification email in [local Mailpit](http://localhost:58025), confirm the link, then [sign in](http://localhost:5174/sign-in). [Account security](http://localhost:5174/settings/security) lists real sessions and supports revocation. Verification/resend and password recovery are integrated; there is no seeded demo password. [Authentication guide](docs/AUTHENTICATION.md).

To review the interface with realistic data, run `pnpm db:seed:demo` after you verify your account. [Demo workspace guide](docs/DEVELOPMENT.md#demo-workspace)

Sign-in opens [workspace home](http://localhost:5174/workspace). First-time accounts create a workspace through details and review; existing members can use the sidebar workspace menu or [workspace directory](http://localhost:5174/workspaces) to select one. Creation and switching use real membership-scoped APIs. Selection is saved in the server session. [Tenancy guide](docs/TENANCY.md).

**Home** is a sales dashboard with four views: Overview, Team, My work and Workspace. It shows key numbers against an earlier period, won deals against target, the forecast, the open pipeline, lead results, deals that need attention with the action that fixes each one, and your own priorities. Choose a period and filters, open the records behind any number, or select **Customize** to arrange your own layout. [Dashboard design](docs/DASHBOARD_DESIGN.md) · [Metric definitions](docs/METRIC_DEFINITIONS.md)

**Tasks** is a board or a list of follow-ups, grouped by status (To do, In progress, Waiting, Done), due date or assignee, for you or everyone. Drag a card or use its **Move** button, and undo any change. Select a task to edit it in a panel beside the board, or **Add task** to plan a new one in a drawer. Filter by overdue, due today or high priority, or search. [Tasks design](docs/TASKS_DESIGN.md)

Use Members to invite verified recipients, change eligible roles and remove memberships; Teams supports real team and assignment management. Owners and Admins manage eligible people. Managers can manage teams. Members and Viewers can browse people and teams. The Roles page explains fixed mappings for permitted users. [Authorization guide](docs/AUTHORIZATION.md).

Open **Leads**, **Contacts**, or **Companies** in a workspace. Qualify a lead, choose its owner, and convert it into a contact with an optional company. [Leads and ownership guide](docs/LEADS.md) · [CRM directory guide](docs/CRM_DIRECTORY.md)

Open **Deals** to move opportunities through the Kanban board. Configure stages in **Pipelines**. [Deals and pipelines guide](docs/DEALS_PIPELINES.md)

Log calls and meetings with their outcome, add notes, tasks, tags, and files from a CRM record, and follow the team's log in **Activity**. [Activities guide](docs/ACTIVITIES.md) · [Activity design](docs/ACTIVITY_DESIGN.md)

Open **Directory** for cross-record search, saved views, custom fields, bulk changes, CSV workflows, and duplicate review. [Directory extensions guide](docs/DIRECTORY_EXTENSIONS.md)

Open **Sales** to review monthly won value, win rate, weighted forecasts, and stage totals by currency. Owners, Admins, and Managers can set monthly workspace sales targets. [Sales dashboard guide](docs/SALES_INTELLIGENCE.md)

Open **Workflows** to build lead and deal automations, schedule a lead follow-up, and review approvals and run history. [Workflow automation guide](docs/WORKFLOW_AUTOMATION.md)

Open **Reports** to build and pin reports, schedule snapshots, and download CSV. **Integrations** provides email templates and delivery history, meeting calendar files, and workflow webhook delivery status. [Integrations and reporting guide](docs/INTEGRATIONS_REPORTING.md)

Open **Settings → Billing** to see the workspace trial, plan limits, and usage. Owners can use Stripe Checkout and the billing portal after Stripe is configured. [Billing guide](docs/BILLING.md)

Open **Platform administration** with a configured operator account to review workspace health, manage suspensions and worker pauses, and help with trials and subscriptions. [Platform administration guide](docs/PLATFORM_ADMINISTRATION.md)

Open a lead to generate or refresh its **AI lead score** when the workspace has enough converted and disqualified leads. The CRM learns from local outcomes and shows the signals behind each score. [AI lead scoring guide](docs/AI_LEAD_SCORING.md)

Open **Integrations → Email → Draft with AI** to generate an editable draft for a contact. Review and approve the text to queue delivery. [AI email assistant guide](docs/AI_EMAIL_ASSISTANT.md)

Open **More ways to add** in a record’s **Activity** section to summarize a pasted conversation and save a reviewed note. [AI conversation summaries guide](docs/AI_CONVERSATION_SUMMARIES.md)

Open a completed Calendar meeting to transcribe a clip or paste a transcript, then review and save its recap. [AI meeting intelligence guide](docs/AI_MEETING_INTELLIGENCE.md)

Open **Sales → Generate recommendations** to prioritize open deals and draft follow-up tasks from CRM evidence. [AI sales recommendations guide](docs/AI_SALES_RECOMMENDATIONS.md)

Open **Directory → Ask in plain language** to find records with a question, review the interpreted filters, and open a match. [Natural language CRM search guide](docs/NATURAL_LANGUAGE_CRM_SEARCH.md)

Open **Reports → Generate with AI** to turn a question into an editable report with a live preview. [AI-generated reports guide](docs/AI_GENERATED_REPORTS.md)

Open an active deal to review its **Deal risk** level, contributing factors, and suggested follow-ups. [Deal risk analysis guide](docs/DEAL_RISK_ANALYSIS.md)

Open **Workflows → Draft with AI** to turn a plain-language request into an editable CRM rule. [Intelligent workflow automation guide](docs/INTELLIGENT_WORKFLOW_AUTOMATION.md)

Open **Directory → Ask AI assistant** to combine workspace record lookups and reports in one question. [CRM assistant guide](docs/CRM_ASSISTANT.md)

## Screenshots

The local app running with sample workspaces. The names and numbers are not real.

### Home dashboard

![Sales overview of the Brightwave Software demo workspace, with key numbers, won deals against target, a forecast, deals that need attention and the member's priorities](docs/screenshots/workspace-home.png)

![Team performance in dark mode, with a table of results for each member above the won deals chart](docs/screenshots/workspace-home-team.png)

### Tasks

![Tasks board grouped by status, with To do, In progress, Waiting and Done columns. Cards show the record, deal value, how late each task is and its priority](docs/screenshots/tasks-board.png)

![The same tasks in dark mode, grouped by due date into Overdue, Today, Next 7 days and Later](docs/screenshots/tasks-board-due-dark.png)

![The Add task drawer beside the board, with title, record, status, priority, due date, assignee and details, and fixed Add task and Cancel buttons](docs/screenshots/tasks-add.png)

### Teams

![Teams directory with search and cards for Customer Success, Partnerships, and Sales Operations](docs/screenshots/teams.png)

### Audit history

![Workspace audit history in dark mode with filters and workspace and team creation events](docs/screenshots/audit-history.png)

### Sign-in

![Dark mode sign-in page with empty email and password fields](docs/screenshots/sign-in.png)

## Foundation

- React, TypeScript, Vite, Tailwind 4, and TanStack Router/Query.
- Shared Radix-based UI primitives, self-hosted Geist, persistent light/dark/system themes, responsive navigation, and an accessible command palette.
- Interactive component guide, recovery/loading states, and a reusable authentication layout preview.
- Registration/email verification, password recovery, Argon2id, cookie sessions with rotation/expiry/revocation, CSRF protection, Redis throttling, and encrypted durable SMTP delivery.
- NestJS REST API and shared Zod response contracts.
- Atomic workspace/Owner/settings creation, retry-safe onboarding, searchable/paginated memberships, session-local switching, membership-derived tenant context, and scoped workspace summaries.
- Database-backed permissions, secure role assignment, concurrent last-owner protection, expiring email invitations, member/team administration and permission-aware navigation.
- PostgreSQL/Prisma schema with tenant-aware relationship constraints.
- Isolated local PostgreSQL, Redis, and Mailpit services.
- Automated checks and a roadmap for the remaining Phase 1 milestones.

## Architecture

The modular monolith keeps web and API independently deployable. `apps/web` owns browser UI; `apps/api` owns server operations and database migrations. `packages/ui` owns shared components and tokens, `packages/contracts` shares response validation, and `packages/typescript-config` shares compiler settings. [Architecture](docs/ARCHITECTURE.md) explains the boundaries.

## Development

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
pnpm test:e2e
pnpm test:e2e:preview
pnpm format:check
```

Integration tests require the isolated `crm_test` database created by the local PostgreSQL container. Browser tests require Playwright Chromium: `pnpm exec playwright install chromium`. [Development guide](docs/DEVELOPMENT.md) documents environment variables and troubleshooting.

Use [Profile](http://localhost:5174/settings/profile), [Preferences](http://localhost:5174/settings/preferences) and [General](http://localhost:5174/settings/workspace) for real settings. Owner/Admin roles can edit General and read workspace audit history; personal history belongs to your account. The notification bell shows actual team assignments. [Settings and audit guide](docs/SETTINGS_AUDIT.md) explains revisions, appearance defaults, notifications and home setup.

## Product and engineering context

- [Full supplied specification](docs/MASTER_SPEC.md)
- [Product](docs/PRODUCT.md) · [Roadmap](docs/ROADMAP.md) · [Progress](docs/PROGRESS.md)
- [Design system](docs/DESIGN_SYSTEM.md) · [Database](docs/DATABASE.md) · [Security](docs/SECURITY.md)
- [Dashboard design](docs/DASHBOARD_DESIGN.md) · [Dashboard architecture](docs/DASHBOARD_ARCHITECTURE.md) · [Metric definitions](docs/METRIC_DEFINITIONS.md)
- [Tasks design](docs/TASKS_DESIGN.md) · [Activities](docs/ACTIVITIES.md) · [Activity design](docs/ACTIVITY_DESIGN.md)
- [Foundation decision](docs/adr/0001-foundation.md) · [Shell decision](docs/adr/0002-application-shell.md) · [Authentication decision](docs/adr/0003-authentication.md)
- [Settings/audit decision](docs/adr/0006-settings-audit.md) · [Settings/audit guide](docs/SETTINGS_AUDIT.md) · [Milestone 1.6 handoff](.planning/plans/01-06-SUMMARY.md)
- [Tenancy decision](docs/adr/0004-tenancy-onboarding.md) · [Authorization decision](docs/adr/0005-authorization-collaboration.md) · [Milestone 1.5 handoff](.planning/plans/01-05-SUMMARY.md)

## Deployment

No infrastructure has been deployed. Local credentials and Compose are for development only. Production hosting, SMTP delivery, secrets, TLS, backup restoration, retention, and operational monitoring remain open before launch. [Production checks](docs/RELEASE_VALIDATION.md#production-checks-still-to-schedule)

## Contributing

Read `AGENTS.md`, follow the phase boundaries, keep changes reviewable, and include relevant verification results. Never reset a database or publish the project without authorization.

## License

Private project. No open-source license has been selected.

# Architecture

## Structure

```text
apps/web                    React/Vite browser application
apps/api                    NestJS server, Prisma schema and migrations
packages/contracts          Zod contracts consumed by both apps
packages/ui                 Shared components and semantic design tokens
packages/typescript-config  Strict shared compiler configuration
infrastructure/docker      Local database initialization
docs                        Requirements, design, decisions, and progress
```

```mermaid
flowchart LR
  Web[React / Vite] -->|same-origin /api proxy in development| API[NestJS REST API]
  API --> Prisma[Prisma / pg adapter]
  Prisma --> DB[(PostgreSQL)]
  API --> Redis[(Redis)]
  API --> Outbox[Encrypted transactional mail outbox]
  Outbox --> Mailpit[Local Mailpit / configured SMTP]
```

This is a modular monolith, with independent web and API builds. Email delivery runs as a small leased outbox consumer inside the API process. The CRM module covers leads, contacts, companies, deals, sales pipelines, and workspace record ownership and activities.

## Foundation boundaries

The API owns environment validation, request IDs, structured logs, safe errors, and dependency health. Liveness is independent of PostgreSQL/Redis. Readiness performs bounded checks and reports only dependency states. Shared contracts validate health responses at the browser boundary.

The web consumes relative `/api` URLs with same-origin cookies. Vite proxies local requests to the API. Authentication validates the exact configured web Origin and session-bound CSRF proof. Production must route the SPA/API through a shared HTTPS origin and validate proxy/cookie behavior; no broad proxy trust is enabled.

## Workspace home

`GET /api/v1/organizations/{organizationId}/today` returns the signed-in member's due tasks, their deals that need attention, and today's meetings in one bounded response. A section is `null` when the member lacks its read permission. "Today" uses the workspace time zone. Deal signals come from the same rules as [deal risk](DEAL_RISK_ANALYSIS.md), with no AI call. The read is passive, so refreshing it does not extend an idle session.

`DashboardModule` serves the sales numbers on Home: totals for a period and its comparison, open pipeline, forecast, lead funnel and sources, team results, deals that need attention, and the records behind each number. Aggregates repeat the tenant and permission predicates in SQL and read from one database snapshot. Each member's layout is stored on the membership with a revision. [Dashboard architecture](DASHBOARD_ARCHITECTURE.md)

## Browser application

`app/layouts/app-shell.tsx` owns the sidebar, topbar, main landmark, phone shortcut bar, search dialog, and quick create. `app/components` holds focused shell pieces and page loading/error states. Feature pages provide content only; the live foundation diagnostics retain their existing Query/API boundary.

Public foundation routes are `/`, `/settings/appearance`, and `/design-system`. Appearance and the interface kit load through TanStack lazy route components; the command palette loads when opened. Stable React, Radix, and TanStack dependencies have separate production chunks with module execution order preserved. Production preview has the same local `/api` proxy as development, and the entire browser suite runs against both builds.

`packages/ui` follows the existing dual-format tsup package pattern and exposes locally owned shadcn-style source components with Radix primitives, cmdk, and Sonner. Global tokens live in `packages/ui/src/styles.css`; feature/layout styles remain scoped by semantic classes. Geist files are served locally, with the supplied font license included in public assets.

Zustand owns two distinct concerns: versioned device-local visual preferences in `features/appearance`, and transient command/mobile-navigation state in `app/stores`. The blocking `public/theme-init.js` script resolves appearance before application modules execute. `ThemeProvider` tracks device changes and cross-tab storage events. Visual preferences never establish identity, tenant context, or authorization.

`RootLayout` selects the existing shell or the shared `AuthLayout`. Lazy account routes are `/sign-in`, `/sign-up`, `/verify-email`, `/forgot-password`, `/reset-password` and `/accept-invitation`. The protected `/settings/security` page and actual account menu list/revoke sessions and sign out. Workspace creation also uses the branded layout; workspace home/directory and switching use the signed-in shell. Members, Teams, team details and Roles are real lazy destinations; the sidebar and command menu share server-derived permitted navigation. The notification bell reads actual recipient-owned team assignment alerts.

`features/auth/api.ts` validates shared contracts and keeps account/CSRF state in TanStack Query. The router uses the same query client and performs a fresh server check for protected navigation. Session-query observer remounts do not cancel the promise the router awaits. BroadcastChannel contains only change notifications; no identity/credential is persisted. Fragment link capture handles same-page navigation and clears the URL without storing the token.

## Account services

`AuthModule` separates strict HTTP contracts, password/crypto/CSRF/cookie boundaries, authentication, account tokens, session persistence, guards, and Redis limits. `MailModule` provides a PostgreSQL transactional outbox and bounded SMTP retries. Token/session creation, reset, verification, and revocation use Prisma transactions; account row locks serialize credential changes. Credential hashes never enter presenters. Session authentication establishes a verified user only; tenant membership and permissions are separate enforced boundaries.

See [Authentication](AUTHENTICATION.md) for the endpoint inventory, expiry/activity rules, mail encryption/leases, and operational limits. Browser tests force the compiled API to use the validated test database and clean up only their run's generated accounts. Development and production-preview web modes use the same real API/SMTP behavior.

## Tenancy and required authorization flow

Authenticated session → verified user → addressed/selected organization → active membership → required permission → scoped repository/transaction → database. `OrganizationsModule` implements directory, creation, selection and summary APIs. `TenantGuard` derives membership context; `PermissionGuard` denies missing metadata/grants. Data queries repeat organization/user/membership and required-grant predicates. Organization IDs supplied by clients never establish authorization. Composite foreign keys prevent tenant-mismatched relationships; they do not replace application authorization.

`Session.activeOrganizationId` is a per-login preference, revalidated against membership. Creation atomically writes organization, five default roles/grants, Owner membership, settings, account-scoped idempotency record and selection. Account locks and active-session checks serialize mutations with credential revocation. Directory cursors are account/search-owned and bounded; their ordered query has a `(userId, createdAt, id)` index. See [Tenancy](TENANCY.md) and [ADR 0004](adr/0004-tenancy-onboarding.md).

Workspace routes are `/workspace`, `/workspaces`, `/workspaces/new` and `/onboarding`. Sign-in enters workspace home and routes accounts without organizations to setup. Query keys include both account and organization; context changes cancel/remove old tenant requests and reload server state. Cross-tab notices contain no identity/selection. New organization mutations reuse the auth Origin/CSRF/no-store middleware. Passive directory polling does not keep sessions alive.

## Collaboration and authorization

`AuthorizationModule` owns current grant lookup, permission metadata, the central role-assignment hierarchy and mutation transactions. `CollaborationModule` separates member, invitation and team controllers/services/repositories. Mutations lock the acting account then the organization, recheck the active session/actor grant and scope target rows; organization serialization protects last-owner rules and invitation consumption. No target account lock is taken. Default mappings are fixed and `roles.manage` is consumed by privileged ownership assignments.

Invitations have hashed single-use seven-day secrets, matching verified recipient identity and current inviter authority checks. Encrypted outbox jobs carry organization/invitation/generation scope, checked before SMTP. Browser acceptance keeps link context only in transient memory through sign-in/up. Team membership never grants organization access or permissions. See [Authorization](AUTHORIZATION.md) and [ADR 0005](adr/0005-authorization-collaboration.md).

Collaboration queries are keyed by account/organization. Passive access refresh runs on focus/every sixty seconds; grant changes remount private content and discard obsolete dialogs. Mutations reuse the workspace cache cancellation/revalidation and notification-only broadcasts. Backend checks apply immediately regardless of the browser's refresh timing.

## Versions and reproducibility

Use Node 24 LTS and pnpm 12. Package versions are exact and the lockfile is checked in. TypeScript 5.9 is intentionally selected because the current ESLint/ts-jest/Swagger compatibility ranges do not all support TypeScript 7. Prisma 7.10.1 avoids the registry's prerelease Prisma 8 tag. The Prisma PostgreSQL driver adapter is mandatory for this Prisma version.

See [ADR 0001](adr/0001-foundation.md). Raw Prisma access is not automatically tenant-safe. Future tenant modules must use membership-derived scope, preserve compound constraints and add adversarial tests, following the organization module.

## Settings and audit

`SettingsModule` owns account/profile/preferences, workspace General, notification reads/acknowledgement and home/checklist services. Account-owned settings use account locks; tenant mutations reuse current-session/grant checks under account→organization locks. Revision counters prevent silent concurrent overwrites. Notification recipient/team compound constraints enforce ownership and tenant consistency.

`AuditModule` provides scoped account/workspace readers and a safe presenter. Domain transactions call the closed `writeAudit` helper directly and await insertion; failure rolls back domain writes. Exclusive scope, snapshots and allowlisted metadata keep account and workspace history separate. Application history has no mutation endpoint, but privileged database tampering/retention require operational controls.

The frontend adds cohesive `settings`, `notifications` and `audit` features. Settings signals refetch server state without discarding drafts. General holds an ephemeral draft above the existing same-scope remount boundary; original revisions remain part of draft values. Actual scope/grant changes discard obsolete drafts. Saved appearance defaults apply after account resolution while immediate theme/sidebar controls remain device-local. Home queries include current grant signatures. See [Settings and audit](SETTINGS_AUDIT.md).

## Core CRM

`CrmModule` handles lead, contact, company, deal, and pipeline reads and mutations. Each table owns `organizationId`. A contact’s optional company, record owners, and a lead’s conversion targets use compound tenant foreign keys. Current grants scope list, detail, filter, and relationship reads. Mutations use the existing account and organization locks, revision checks, and transactional audit writer with generic record labels.

The browser CRM feature reuses workspace access, request cancellation, shared forms and paged directory controls. Read cache keys include the account, workspace and relevant read grants. Mutations invalidate current workspace CRM and audit queries. Lead conversion and assignment use the same mutation locks and audit writer. The member-removal transaction clears CRM ownership before deleting the membership. Pipeline stage configuration and deal movement reuse the organization lock. Deal rows reference a stage by workspace, pipeline and stage ID together. The Kanban uses bounded scoped reads and an accessible move dialog alongside drag-and-drop. [CRM directory](CRM_DIRECTORY.md) · [Leads and ownership](LEADS.md) · [Deals and pipelines](DEALS_PIPELINES.md)

Activities use current CRM record grants in the timeline, workspace feed, My Tasks, and file download. File bodies live in a separate PostgreSQL table so lists select metadata only. The upload endpoint has its own bounded JSON parser. [Activities](ACTIVITIES.md)

The directory module offers a shared scoped browse surface for leads, contacts, companies, and deals. Typed field definitions live per workspace and record type. Record values are keyed by field ID. Personal views belong to the membership. Bulk mutations, CSV imports, and merges reuse guarded workspace transactions. [Directory extensions](DIRECTORY_EXTENSIONS.md)

Sales reports group deal counts and decimal amounts by stage in a consistent workspace snapshot. Each query repeats report, deal, and pipeline permissions. Indexed date predicates handle actual and expected closes independently. Monthly targets have a workspace, month, and currency key and use the shared mutation lock and transactional audit writer. [Sales intelligence](SALES_INTELLIGENCE.md)

`WorkflowModule` owns revisioned rule configuration, scoped run history, and a bounded PostgreSQL runner. CRM writes queue matching rules in the same transaction as the source event. A compound workflow and event key deduplicates runs. The runner locks the activating account and workspace, rechecks rule revision and current grants, and commits all CRM effects and the final run status in one transaction. Failed transactions record bounded backoff independently. Approval and retry actions share the workspace mutation lock. [Workflow automation](WORKFLOW_AUTOMATION.md)

`ReportingModule` uses scoped aggregate queries for live report results and scheduled snapshots. The scheduler serializes against workspace edits and rechecks the saving member’s grants. `IntegrationsModule` reuses the encrypted mail queue for contact email and exports scoped calendar meetings. Workflow actions enqueue webhook work in the same transaction as CRM changes. The dispatcher rechecks delegation, signs the request, and resolves each deployment-configured destination to a permitted IPv4 address. [Integrations and reporting](INTEGRATIONS_REPORTING.md)

`BillingModule` maps a workspace to one Stripe customer and reconciles subscriptions under the workspace lock. Checkout reservations persist before the provider call and reuse an idempotency key. Signed external events have a narrow raw-body endpoint and persist event IDs after successful reconciliation. Entitlements derive from the confirmed period or local trial end. Resource gates reuse workspace locks, and report and webhook workers recheck current feature access. [Billing](BILLING.md)

## Platform administration

`PlatformModule` uses the verified account session and a deployment-configured role directory. It projects workspace and billing summaries in read snapshots. Administrator commands lock the acting account and workspace, check the original operations revision, and write the state change and audit entry together. Workspace suspension gates membership-backed access, and worker claims honor suspension and per-workspace report and webhook pauses. Stripe updates continue to reconcile the workspace subscription under the workspace lock. [Platform administration](PLATFORM_ADMINISTRATION.md)

## AI lead scoring

`LeadScoringService` computes a Bernoulli naive Bayes estimate from bounded workspace cohorts. It uses field presence as model inputs. The compound workspace and lead key scopes the latest snapshot and removes it with the lead. Score writes reuse CRM's session, permission, locking, revision, and audit boundaries. [AI lead scoring](AI_LEAD_SCORING.md)

## AI email assistant

`AiEmailService` validates the actor and contact and records a bounded generation attempt in a workspace transaction. The OpenAI adapter implements the email draft provider contract using structured output. The provider call runs outside database locks. Before returning a validated draft, the service rechecks the session, grants, and contact revision. The reviewed send path shares the template mail queue and records a keyed hash for idempotency while encrypting the delivery payload. [AI email assistant](AI_EMAIL_ASSISTANT.md)

## AI conversation summaries

`AiModule` shares the structured text transport between the email assistant and conversation summaries. `ConversationSummariesService` reserves an audited attempt before the provider request, then validates the result and rechecks the record under the workspace lock. The prepared audit ID binds approval to the actor, parent record, and original revision. The approved note uses the same ID, so retries reuse the saved note. [AI conversation summaries](AI_CONVERSATION_SUMMARIES.md)

## AI meeting intelligence

`MeetingIntelligenceService` checks Calendar scope before and after provider requests. The audio adapter sends a bounded clip using multipart form data. The structured text adapter receives the reviewed transcript. The generation audit records hold meeting identifiers and revisions. The approved recap is stored on the meeting with its own saved timestamp, and approving a recap increments the meeting revision. [AI meeting intelligence](AI_MEETING_INTELLIGENCE.md)

## AI sales recommendations

`SalesRecommendationsService` applies workspace authorization and selects a bounded set of open deals with CRM follow-up signals. The structured text adapter ranks request-local references and signal codes. The service verifies the selected pairs and rereads current permissions, deal revisions, and signal eligibility before presenting results. Generation records a workspace audit event. Follow-up drafts use the standard Activities flow for editing and saving. [AI sales recommendations](AI_SALES_RECOMMENDATIONS.md)

## Natural language CRM search

`NaturalSearchService` sends a submitted phrase, readable record types, and the UTC date to the structured text adapter. The response schema allows a fixed set of directory filters. The service validates the filter combinations and rechecks the session and permissions before the Directory repository executes the bounded scoped queries. The shared Directory result presentation links to the underlying records. The audit event records the actor, workspace, timestamp, and generic search action. [Natural language CRM search](NATURAL_LANGUAGE_CRM_SEARCH.md)

## AI-generated reports

`AiReportsService` sends the report request and readable dataset codes to the structured text adapter. It accepts a dataset and one of the supported periods, then rechecks session, workspace, and source grants before running `computeReport`. The response includes the editable draft and its live result. The audit event records the generation attempt. The existing report builder handles saving, dashboard pins, schedules, and exports. [AI-generated reports](AI_GENERATED_REPORTS.md)

## Deal risk analysis

`DealRiskService` shares the signal definitions used by Sales Recommendations and assigns a risk level using fixed weights. The snapshot applies the deal, pipeline, and activity grants to the current evidence. Optional AI prioritization submits the signal codes outside database locks and accepts a complete ordering of those codes. It locks the workspace again to recheck the deal revision, session, and evidence before returning that ordering. [Deal risk analysis](DEAL_RISK_ANALYSIS.md)

## Intelligent workflow automation

`AiWorkflowsService` derives supported options from the same trigger and action grants used for activation and execution. The structured text adapter produces a bounded plan from the request and permitted types. The API maps self-assignment to the current tenant membership, validates the workflow schema, selects run approval, and rechecks the session and execution grants before returning the draft. The standard workflow editor and runner handle saving, activation, and per-run approval. [Intelligent workflow automation](INTELLIGENT_WORKFLOW_AUTOMATION.md)

## Agentic AI architecture

`CrmAssistantModule` has a structured planner and two read-only tool handlers. The planner receives a question and the available kinds. The API validates the plan and rechecks all source grants together. It executes each call in order through the Directory repository or the report calculator, then returns bounded evidence cards with record links and report periods. The workspace audit event meters each planning attempt. [CRM assistant](CRM_ASSISTANT.md)

## MCP integrations

`McpModule` serves stateless Streamable HTTP with external OAuth token introspection. Each bearer token is bound to a workspace resource URL. An approved issuer, client, and subject grant identifies a verified CRM membership through a compound foreign key. The server rechecks the grant under the account and workspace locks before invoking the existing assistant tools.

The outbound client calls a configured support tool after checking current workspace approval and the user's CRM session and grants. It releases database locks before contacting the connector and rechecks access before returning results. Connection settings and tool usage appear in workspace audit history. [MCP integrations](MCP_INTEGRATIONS.md)

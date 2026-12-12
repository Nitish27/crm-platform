# Roles, permissions and teams

Milestone 1.5 adds permission-based workspace collaboration to the existing account and tenancy boundaries. Milestone 1.6 uses `organization.update` and `audit.read` for General and workspace history. Core CRM adds contact, company, lead, conversion, and record assignment grants. [ADR 0005](adr/0005-authorization-collaboration.md) records the policy decisions.

## Default roles

Each organization owns five fixed roles and their database-backed `RolePermission` grants. The additive migration backfills existing organizations while preserving their memberships and role IDs; new organizations create the same mappings.

| Permission            | Owner | Admin | Manager | Member | Viewer |
| --------------------- | ----- | ----- | ------- | ------ | ------ |
| `organization.read`   | Yes   | Yes   | Yes     | Yes    | Yes    |
| `organization.update` | Yes   | Yes   | —       | —      | —      |
| `audit.read`          | Yes   | Yes   | —       | —      | —      |
| `members.read`        | Yes   | Yes   | Yes     | Yes    | Yes    |
| `members.invite`      | Yes   | Yes   | —       | —      | —      |
| `members.update`      | Yes   | Yes   | —       | —      | —      |
| `members.remove`      | Yes   | Yes   | —       | —      | —      |
| `teams.read`          | Yes   | Yes   | Yes     | Yes    | Yes    |
| `teams.create`        | Yes   | Yes   | Yes     | —      | —      |
| `teams.update`        | Yes   | Yes   | Yes     | —      | —      |
| `teams.delete`        | Yes   | Yes   | Yes     | —      | —      |
| `roles.read`          | Yes   | Yes   | Yes     | —      | —      |
| `roles.manage`        | Yes   | —     | —       | —      | —      |
| `contacts.read`       | Yes   | Yes   | Yes     | Yes    | Yes    |
| `contacts.create`     | Yes   | Yes   | Yes     | Yes    | —      |
| `contacts.update`     | Yes   | Yes   | Yes     | Yes    | —      |
| `contacts.delete`     | Yes   | Yes   | —       | —      | —      |
| `companies.read`      | Yes   | Yes   | Yes     | Yes    | Yes    |
| `companies.create`    | Yes   | Yes   | Yes     | Yes    | —      |
| `companies.update`    | Yes   | Yes   | Yes     | Yes    | —      |
| `companies.delete`    | Yes   | Yes   | —       | —      | —      |
| `leads.read`          | Yes   | Yes   | Yes     | Yes    | Yes    |
| `leads.create`        | Yes   | Yes   | Yes     | Yes    | —      |
| `leads.update`        | Yes   | Yes   | Yes     | Yes    | —      |
| `leads.delete`        | Yes   | Yes   | —       | —      | —      |
| `leads.convert`       | Yes   | Yes   | Yes     | Yes    | —      |
| `crm.assign`          | Yes   | Yes   | Yes     | —      | —      |
| `deals.read`          | Yes   | Yes   | Yes     | Yes    | Yes    |
| `deals.create`        | Yes   | Yes   | Yes     | Yes    | —      |
| `deals.update`        | Yes   | Yes   | Yes     | Yes    | —      |
| `deals.delete`        | Yes   | Yes   | —       | —      | —      |
| `pipelines.read`      | Yes   | Yes   | Yes     | Yes    | Yes    |
| `pipelines.manage`    | Yes   | Yes   | Yes     | —      | —      |
| `activities.read`     | Yes   | Yes   | Yes     | Yes    | Yes    |
| `activities.write`    | Yes   | Yes   | Yes     | Yes    | —      |
| `activities.delete`   | Yes   | Yes   | —       | —      | —      |
| `directory.read`      | Yes   | Yes   | Yes     | Yes    | Yes    |
| `directory.configure` | Yes   | Yes   | Yes     | —      | —      |
| `directory.import`    | Yes   | Yes   | Yes     | —      | —      |
| `directory.export`    | Yes   | Yes   | Yes     | —      | —      |
| `directory.merge`     | Yes   | Yes   | —       | —      | —      |

Members can create and update CRM records and convert qualified leads. Viewers can read CRM records. Owners, Admins, and Managers can reassign records when they also have update access to the resource. [Leads and ownership](LEADS.md) Related data requires read access to its own record type. CRM endpoint permissions are documented in the [directory guide](CRM_DIRECTORY.md). `roles.manage` controls privileged ownership/Admin assignment within the central assignment policy.

An Owner can assign/manage all default roles. Assigning or managing an Owner/Admin requires `roles.manage`. An Admin can invite, change or remove only Manager, Member and Viewer memberships; peers, Owners and self-promotion are forbidden. A destination role's actual grants must also be a subset of the actor's grants. These rules are centralized in `authorization/permission-policy.ts`; endpoints first require their operation's permission.

The last Owner cannot be demoted or removed. Transactions lock the acting account and then the organization, reload the active session and current actor grants, and check owner count under that organization lock. Concurrent demotions/removals cannot leave zero Owners. Adding another Owner requires explicit UI review; there is no implicit ownership transfer.

## Enforcement and data isolation

The request flow is verified `SessionGuard` → membership-derived `TenantGuard` → deny-by-default `PermissionGuard` → scoped repository or locked mutation. Missing permission metadata fails closed. Read queries repeat the acting account, membership, organization and required grant in their data predicates. Mutations recheck authority inside the transaction and scope every target lookup/write by `organizationId`. Existing compound foreign keys reject tenant-mismatched roles, invitations, teams and memberships.

Removing a member removes their team assignments, invalidates/deletes invitations issued by that membership and clears only their session selections for that organization. Their account, other workspace memberships and login sessions remain intact. Selection never grants access.

## HTTP contract

Paths start with `/api/v1`. All operations require verified sign-in. Workspace endpoints also require membership and the listed permission. Responses use no-store headers and shared strict Zod contracts. Every mutation requires configured exact `Origin`, JSON and the current session-bound `X-CSRF-Token` from `/auth/session`. Send `{}` for mutations without other fields. Local Swagger supplies request/response schemas.

| Method/path                                                                 | Permission                | Input/result                                                    |
| --------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------------------- |
| `GET /organizations/:organizationId/access`                                 | `organization.read`       | Passive current role, grants and assignable roles.              |
| `GET /organizations/:organizationId/roles`                                  | `roles.read`              | Fixed role/permission reference.                                |
| `GET /organizations/:organizationId/members`                                | `members.read`            | Searched/paged members and action capabilities.                 |
| `PATCH /organizations/:organizationId/members/:membershipId`                | `members.update`          | `{ roleId }`; assignment/last-owner safeguards; `{ ok: true }`. |
| `DELETE /organizations/:organizationId/members/:membershipId`               | `members.remove`          | Scoped removal; `{ ok: true }`.                                 |
| `GET /organizations/:organizationId/invitations`                            | `members.invite`          | Searched/paged status without credentials.                      |
| `POST /organizations/:organizationId/invitations`                           | `members.invite`          | `{ email, roleId }`; queues email; 201 `{ ok: true }`.          |
| `POST /organizations/:organizationId/invitations/:invitationId/resend`      | `members.invite`          | Rotates link and queues replacement; 200 `{ ok: true }`.        |
| `POST /organizations/:organizationId/invitations/:invitationId/revoke`      | `members.invite`          | Invalidates link and pending delivery; 200 `{ ok: true }`.      |
| `POST /invitations/inspect`                                                 | Matching verified account | `{ token }`; workspace name/identifier, role and expiry.        |
| `POST /invitations/accept`                                                  | Matching verified account | `{ token }`; consumes once, returns/selects workspace.          |
| `GET /organizations/:organizationId/teams`                                  | `teams.read`              | Searched/paged teams and actual member counts.                  |
| `POST /organizations/:organizationId/teams`                                 | `teams.create`            | `{ name, description? }`; 201 `{ team }`.                       |
| `GET /organizations/:organizationId/teams/:teamId`                          | `teams.read`              | `{ team }`.                                                     |
| `PATCH /organizations/:organizationId/teams/:teamId`                        | `teams.update`            | `{ name, description? }`; `{ team }`.                           |
| `DELETE /organizations/:organizationId/teams/:teamId`                       | `teams.delete`            | Deletes team/assignments; `{ ok: true }`.                       |
| `GET /organizations/:organizationId/teams/:teamId/members`                  | `teams.read`              | Searched/paged assigned members.                                |
| `PUT /organizations/:organizationId/teams/:teamId/members/:membershipId`    | `teams.update`            | Idempotently assigns existing workspace member; `{ ok: true }`. |
| `DELETE /organizations/:organizationId/teams/:teamId/members/:membershipId` | `teams.update`            | Removes assignment, retains workspace access; `{ ok: true }`.   |

Lists accept `q` up to 100 characters, UUID `cursor` and `limit` 1–50 (default 20). They return `total` and `nextCursor`, order by `createdAt`/`id`, and fetch at most limit plus one. Cursors must belong to the addressed scope and current search. Team names are trimmed, 1–100 characters without control characters and unique within an organization; descriptions are trimmed and at most 500 characters. Duplicate names return `TEAM_NAME_UNAVAILABLE` with a safe `name` field error. The member directory includes at most ten team labels per member; the dedicated team directory/details remain paginated.

Missing/foreign resources return indistinguishable 404s. Missing permission and disallowed assignments return 403; last-owner, duplicate pending invitation, existing-member and closed-invitation conflicts return 409. Invalid/expired/used/revoked links return 400; a mismatching email returns 403 without disclosing the invited address. Curated Problem Details codes are defined in the shared authorization contract.

## Invitation lifecycle and delivery

Invitations normalize email using the account contract. Only eligible roles can be invited/resend/revoked. A duplicate pending invitation returns a conflict; existing members cannot be invited. Resend is available for pending/expired invitations, rotates the 256-bit secret and extends expiry seven days. A revoked invitation can be replaced by creating a new invitation for that email; accepted invitations cannot be resent.

Secrets appear only in the email URL fragment, are removed from the address bar on capture and are stored as SHA-256 digests in credential columns. API acknowledgements/list responses never expose them. The recipient must sign in with the same verified normalized email. Inspection checks that identity before revealing workspace details. Acceptance rechecks expiry, generation, current inviter membership/permission and assignability under the organization lock; conditional consumption permits one winner. If the account already joined meanwhile, its existing role is preserved. A revoked/expired session rolls back consumption, membership creation and selection.

The acceptance page retains the fragment only in transient memory across SPA sign-in/up. For a new account, verify the account in another tab, return to the original tab and sign in, or reopen the invitation email afterward. Reloading loses the transient token; reopen the original email to recover. No token, identity or selection is saved in browser storage.

Invitation outbox rows retain the sender's user owner and add organization, invitation and token-generation scope. An all-or-none check and compound invitation foreign key protect that scope. Account mail remains unscoped. Before SMTP, the worker checks the matching generation, pending/unexpired status, current inviter identity/grants and assignment authority. Invalid jobs erase their encrypted payload and stop retrying. Resend, revoke, acceptance and inviter removal cancel obsolete pending mail. Already accepted SMTP delivery cannot be recalled; a concurrent change after the worker's preflight may still deliver an unusable link, and acceptance always rechecks authority.

The existing encrypted outbox leases jobs, tries at most five deliveries and erases content on success. Issue/resend/inspect/accept actions use separate Redis buckets: 20 per acting account and 50 per IP in fifteen minutes. Redis failure fails closed. Local checks use Mailpit; no preview API bypasses email delivery.

## Teams and browser behavior

Teams group existing organization memberships and confer no permissions. Manager can manage teams but cannot administer workspace roles or invitations. Member/Viewer can view people and teams. Removing a team or assignment never deletes a workspace membership.

`/members`, `/teams`, `/teams/:teamId` and `/roles` use server capabilities for navigation/actions and real API data. Search, the sidebar and Settings share the same permitted destinations. Destructive changes have confirmation; forms preserve drafts after request failure and focus invalid/conflicting fields. Dialogs render through shared portals. Tables scroll inside labeled keyboard-focusable regions; the member picker keeps its footer visible while results scroll.

Query keys include account and organization. Acknowledged mutations cancel/remove private tenant caches, reload server context and send notification-only cross-tab refreshes. Scope/grant changes remount private content and close obsolete dialogs. Access refreshes on focus and every sixty seconds, passively; it does not extend session idle expiry. Lists do not continuously poll. The API enforces changes immediately, while another account's open page learns them on the next refresh. Failed access checks hide private content and offer retry/workspace recovery. One exception: a record form opened from **New** keeps what the user typed through a temporary failure (offline, rate limited or a server error). It closes when access is refused or the workspace changes.

## Operations and remaining scope

Apply the three additive 1.5 migrations with `pnpm db:migrate`; never reset a database. They backfill roles/grants, scope invitation delivery and add team-directory indexes. See [Development](DEVELOPMENT.md) for local services, validated `_test` databases and scoped cleanup. Run integration and browser suites sequentially because their API mail workers share the local test database.

[Progress](PROGRESS.md) records actual checks and [Authorization review](AUTHORIZATION_REVIEW.md) records boundaries and findings. Settings/audit writes/history are documented in [Settings and audit](SETTINGS_AUDIT.md). Custom roles, retention and cleanup, RLS and production transport remain open. [Release validation](RELEASE_VALIDATION.md) records the completed Phase 1 local checks.

[Deals and pipelines](DEALS_PIPELINES.md) describes the permissions for viewing, moving and assigning deals and configuring stages.

[Activities](ACTIVITIES.md) documents activity and attachment grants and the required parent-record access.

[Directory extensions](DIRECTORY_EXTENSIONS.md) documents the additional record, activity, assignment, CSV, and merge checks.

All five default roles can read sales reports with `sales.read`, `deals.read`, and `pipelines.read`. Owners, Admins, and Managers can save targets with `sales.targets.manage` and the report grants. [Sales dashboard](SALES_INTELLIGENCE.md)

Owners, Admins, and Managers receive `workflows.read` and `workflows.manage`. The workflow runner rechecks the activating member’s workspace membership and current action grants before every execution. [Workflow automation](WORKFLOW_AUTOMATION.md)

The default roles receive `reports.read` and `integrations.read`. Owners, Admins, and Managers also receive `reports.manage`, `integrations.manage`, and `webhooks.use`. Dataset grants apply to live data and snapshots. Contact grants apply to linked meetings and email. [Integrations and reporting](INTEGRATIONS_REPORTING.md)

Owners and Admins receive `billing.read`. Owners also receive `billing.manage` for checkout, portal sessions, and subscription refresh. Workspace plan limits apply in addition to each operation’s role grants. [Billing](BILLING.md)

## Platform operator roles

The API configures platform `SUPPORT` and `ADMIN` roles by verified account UUID. Both can read bounded cross-workspace summaries. Only `ADMIN` can change workspace operations and perform the billing support actions. Every command rechecks the session and operator role inside the workspace transaction before enforcing its revision and writing audit history. Suspension gates workspace access independently of role grants and applies to invitation acceptance and background workers. [Platform administration](PLATFORM_ADMINISTRATION.md)

## AI lead scoring

`leads.read` grants access to the score and outcome counts inside the workspace. Generating a score also requires `leads.update`. Generation rechecks both grants and the active account session under the workspace lock. [AI lead scoring](AI_LEAD_SCORING.md)

## AI email assistant

Draft generation and reviewed sends require `integrations.manage` and `contacts.read`. Deployment configuration enables generation per workspace. The API rechecks both grants and the contact revision after generation and before returning the draft. Review and approval call the existing tenant-scoped mail queue with the exact subject and body the sender chose. [AI email assistant](AI_EMAIL_ASSISTANT.md)

## AI conversation summaries

Generation and approval require both activity grants and the grants used to read the selected CRM record. The API rechecks authorization and the record revision after provider generation and before first approval. Approval is scoped to the original member, workspace, and record. [AI conversation summaries](AI_CONVERSATION_SUMMARIES.md)

## AI meeting intelligence

Recap reads require `integrations.read` and `contacts.read`. Transcription, drafting, and approval also require `integrations.manage`. An approved workspace can send audio and transcript text to the configured model for a completed meeting. Approval is bound to the preparing member, workspace, meeting, and original revision. [AI meeting intelligence](AI_MEETING_INTELLIGENCE.md)

## AI sales recommendations

Checking availability and generating recommendations require `sales.read`, `deals.read`, and `pipelines.read`. Overdue task evidence also requires `activities.read`. The workspace must be explicitly enabled for generation. Saving a follow-up task uses the existing deal and Activities grants, including `activities.write`. [AI sales recommendations](AI_SALES_RECOMMENDATIONS.md)

## Natural language CRM search

Availability and searches require `directory.read` in the addressed workspace. Search also requires workspace opt-in and the respective read grant for each record type. Deal searches require `pipelines.read`. The same membership and grants are rechecked after the provider returns and repeated in the database filters. [Natural language CRM search](NATURAL_LANGUAGE_CRM_SEARCH.md)

## AI-generated reports

Availability and generation require `reports.read` in the addressed workspace. Generation requires opt-in and the selected dataset’s source grants. The API checks those grants again before computing the report. Saving, pinning, and configuring scheduled snapshots use the existing `reports.manage` grant and plan limits. [AI-generated reports](AI_GENERATED_REPORTS.md)

## Deal risk analysis

Risk reads and AI prioritization require `deals.read` and `pipelines.read`. Overdue task evidence requires `activities.read`. The API reapplies these grants before returning the prioritized evidence and records the attempt in the workspace audit history. [Deal risk analysis](DEAL_RISK_ANALYSIS.md)

## Intelligent workflow automation

AI workflow drafting requires `workflows.read`, `workflows.manage`, and the current permissions for the chosen trigger and actions. The API derives allowed choices before the provider call and rechecks the required grants before returning the draft. The standard workspace checks apply on save, activation, and execution. [Intelligent workflow automation](INTELLIGENT_WORKFLOW_AUTOMATION.md)

## CRM assistant

Assistant access and requests require workspace opt-in and `directory.read`. Directory lookups apply the grant for the chosen record type, including `pipelines.read` for deals. Report tools apply `reports.read` and the dataset's source grants. The API checks all tool permissions again after planning and applies them to the database queries. [CRM assistant](CRM_ASSISTANT.md)

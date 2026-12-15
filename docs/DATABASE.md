# Database

PostgreSQL 17 with Prisma 7 and the PostgreSQL driver adapter. The schema covers the SaaS foundation and workspace CRM records.

## Relationships

```mermaid
erDiagram
  User ||--o{ OrganizationMembership : joins
  Organization ||--o{ OrganizationMembership : contains
  Organization ||--o{ Role : defines
  Role ||--o{ RolePermission : grants
  Permission ||--o{ RolePermission : describes
  Role ||--o{ OrganizationMembership : assigned
  Organization ||--o{ Team : contains
  Team ||--o{ TeamMembership : contains
  OrganizationMembership ||--o{ TeamMembership : joins
  Organization ||--o{ Invitation : invites
  Role ||--o{ Invitation : assigns
  User ||--o{ Session : owns
  Organization o|--o{ Session : selected
  User ||--o{ OrganizationCreation : requests
  Organization ||--o| OrganizationCreation : deduplicates
  User ||--o{ EmailVerificationToken : verifies
  User ||--o{ PasswordResetToken : recovers
  User ||--o{ MailDelivery : queues
  User ||--o| UserPreference : configures
  Organization ||--o| OrganizationSetting : configures
  Organization ||--o{ AuditLog : records
  User ||--o{ AuditLog : personal_history
  OrganizationMembership ||--o{ Notification : receives
  Team ||--o{ Notification : concerns
  OrganizationMembership ||--o{ OnboardingDismissal : skips
  OrganizationMembership ||--o| DashboardPreference : arranges
```

User display name and avatar live on `User`, fulfilling the profile requirement without a redundant profile table. UUIDs identify entities; join tables use compound primary keys. Timestamps use PostgreSQL `timestamptz` and UTC.

## Tenant boundaries

`organizationId` is the canonical tenant key. Roles, memberships, teams, invitations, settings and workspace audit records are organization-owned; personal audit records are account-owned in an exclusive nullable scope. Composite unique keys on `(organizationId, id)` support composite foreign keys: membership → role, invitation → role/inviter membership, team membership → team/organization membership, and role permission → role.

These constraints reject cross-organization references even when the referenced UUID exists. They do not prevent an unscoped query from reading another organization's rows. Milestone 1.4 adds membership-derived tenant context, scoped organization queries and adversarial HTTP tests. Future modules must reuse that boundary. PostgreSQL RLS is deferred until its transaction and connection-pool strategy is explicitly designed.

`Session.activeOrganizationId` is nullable, indexed, and references the organization with `ON DELETE SET NULL`. It stores preference only; membership is checked on access. `OrganizationCreation` has account/request UUID primary key, unique organization FK and normalized request digest for safe concurrent creation retries. Creation/selection use the same account lock and active-session checks as credential changes. The directory's membership order is indexed by `(userId, createdAt, id)`. Migrations are additive; existing identities and sessions remain valid, with old selections initially null.

## Identity and deletion

Session, verification, and reset tokens are generated/hashed/consumed by the authentication module. Session/email credentials are SHA-256 digests in their token columns; passwords use salted Argon2id. Milestone 1.5 invitations use hashed, expiring single-use secrets with verified recipient/current inviter checks. Expiry and user indexes support cleanup and active-session queries.

Milestone 1.3's additive `MailDelivery` migration provides a user-owned transactional outbox. Pending delivery content is encrypted with AES-256-GCM and erased after SMTP acceptance. Sent/next-attempt and user/kind indexes support leasing/retries and account-token replacement. A nonnegative-attempt constraint protects the retry counter. Account row locks plus conditional token updates serialize login/reset/verification and enforce single use. No tenant-schema constraints were changed.

Identity child records cascade when their user is deleted. Memberships and invitations restrict role deletion; team memberships cascade on removal of the associated membership/team. An invitation's inviter membership is restricted: membership removal must revoke/delete dependent invitations transactionally before removal. Audit actors are nullable so user deletion can preserve organization history. Organization deletion requires its eventual explicit product/retention policy; no deletion API is implemented.

## Authorization and collaboration migrations

`202611270003_authorization_roles` inserts the eleven consumed permissions and backfills all five organization roles/grants without replacing existing role or membership IDs. New organization bootstrap uses the same mappings. Role definitions are fixed; no custom-role editing API exists.

`202611270004_invitation_delivery_scope` adds optional organization/invitation/token-generation scope to `MailDelivery`, a compound invitation foreign key with cascading deletion and an all-or-none check. Account mail stays unscoped; invitation mail retains the sender as its user owner. Pending encrypted payloads are erased after successful SMTP or rejected job authorization; token credential columns contain digests. It also adds member/invitation directory indexes.

`202611270005_team_directory_indexes` adds `(organizationId, createdAt, id)` on teams and `(organizationId, teamId, createdAt, id)` on assignments. Lists are bounded and cursors are scope/search checked. Substring search still uses ordinary case-insensitive predicates; trigram/full-text indexing should be based on measured scale rather than assumed here.

Collaboration mutations lock the acting account then organization and recheck session/current permissions. Last-owner counts, member changes, invitation consumption and team mutations serialize on that organization row. Removal clears scoped selections and team assignments, invalidating inviter-dependent links first. Teams confer no grants. [Authorization](AUTHORIZATION.md) describes the complete rules.

## Migrations and seeds

`pnpm db:migrate` applies checked-in migrations without resetting data. Use `pnpm db:migrate:dev --name descriptive_name` for an intentional schema change. Review generated SQL. Never use `db push` or destructive reset as a production migration strategy.

Integration/browser tests use a distinct database whose name ends in `_test`. Development containers initialize `crm_test`; runners and browser cleanup refuse application database URLs before constructing a client. Cleanup targets only generated records belonging to the current test/run. There are no reusable passwords; register through the real local flow and verify through Mailpit. `pnpm db:seed:demo` adds an optional [demo workspace](DEVELOPMENT.md#demo-workspace) to the local development database.

Browser cleanup identifies organizations through creation records owned by the current run’s generated users. It removes those organizations’ invitations and CRM records before deleting their memberships and organizations, then removes the generated accounts. Integration tests track their own IDs. No database reset is required. Run integration and browser suites sequentially so a browser API mail worker cannot consume an integration fixture's pending mail.

## Settings, notification and audit migrations

Milestone 1.6 adds five additive migrations (006–010): profile/preference revision counters and review/default timestamps; General revisions/review plus organization.update/audit.read grants; recipient-owned Notification; per-membership OnboardingDismissal; and exclusive account/workspace AuditLog scopes with safe actor/resource snapshots. Counters have nonnegative checks. Optional step values have a database allowlist.

Notification's recipient foreign key includes organization, membership and user together; its team foreign key includes organization/team. Membership/team deletion cascades alerts. Notification user/time/ID and recipient/team indexes support scoped reads and cascades. Onboarding dismissal keys include organization/membership/step. Account audit history cascades with its account; nullable actor references preserve workspace snapshots. A scope XOR check rejects both/neither scope. Account and workspace/action timeline indexes complement the organization/time/ID index. Audit ordering uses createdAt descending, ID ascending.

There is no automatic retention/archive job. Bound response sizes do not guarantee cheap substring searches on large history; measure query plans and design search/retention before high-volume production use. See [Settings and audit](SETTINGS_AUDIT.md).

## CRM records

`Company` and `Contact` each have an organization foreign key, UUID, revision, creation time, and update time. The optional company link references `Company(organizationId, id)` through `Contact(organizationId, companyId)`. Linked contacts block an individual company deletion, while the existing organization cascade removes both record types. List indexes cover organization, creation time and ID. A second contact index supports company-filtered pages.

```mermaid
erDiagram
    Organization ||--o{ Company : contains
    Organization ||--o{ Contact : contains
    Company o|--o{ Contact : links
```

See the [CRM directory guide](CRM_DIRECTORY.md) for deletion, permissions, and revision semantics.

## Leads and ownership

Migration `202612010002_leads_and_record_ownership` adds the Lead table and nullable ownership keys for leads, contacts, and companies. Existing CRM rows keep their data and start unassigned. Owners reference `OrganizationMembership(organizationId, id)`. The migration adds six grants and backfills the five default role mappings.

A lead has bounded person, company, and source fields, an explicit status, and a revision. The database requires a conversion timestamp for converted leads and prevents non-converted leads from having conversion data. Same-workspace foreign keys constrain conversion links. Contact and company deletion clear the associated conversion references within the write transaction. Workspace member removal clears owner references, increments revisions, and then removes the member. The owner, stage, and conversion indexes support lists and cleanup.

[Leads and ownership](LEADS.md) describes the status and permission rules.

## Deals and pipeline stages

Migration `202612010003_deals_and_pipelines` adds SalesPipeline, SalesStage and Deal. Each stage has an ordered position, open/won/lost kind, and a validated probability. A deal references `SalesStage(organizationId, pipelineId, id)`. Compound membership, contact and company foreign keys keep relationship IDs inside the workspace.

Deal paging uses workspace, pipeline, stage, creation time and ID. Separate owner and relationship indexes support scoped filters and clearing links. Deleting a linked record or removing the owner membership clears the affected references in the same transaction and increments deal revisions. The migration also backfills the starter Sales pipeline and six grants. New workspace creation installs the same configuration atomically. [Deals and pipelines](DEALS_PIPELINES.md)

## Record activity and attachment storage

Migration `202612010004_record_activities` adds RecordActivity and ActivityAttachment. A database check requires exactly one lead, contact, company, or deal reference. Compound keys scope each parent and an optional task assignee to the workspace. Parent deletion cascades through activity metadata and any attachment bytes. Member removal clears task assignments and advances their revisions.

Indexes support newest-first activity paging, per-record timelines, and task assignment queries. Files use a workspace-scoped one-to-one bytea table with a per-file size check. The service enforces record and workspace quotas under the organization lock. The migration also backfills three activity permissions. [Activities](ACTIVITIES.md)

Migration `202612140001_task_board` adds `stage` (TODO, IN_PROGRESS or WAITING) and `priority` (HIGH, NORMAL or LOW) to RecordActivity, and an index on workspace, kind and completion time. Existing rows get TODO and NORMAL. A database check keeps those defaults on anything that is not a task. Done is not stored as a stage: `completedAt` stays the only record of a finished task.

## Directory fields and personal views

Migration `202612010005_directory_extensions` adds DirectoryField and DirectorySavedView and JSON objects for field values on each CRM record. Existing rows receive empty values. A field belongs to a workspace and a record type, with its type and select choices fixed on creation. The mutation service validates every value against an active definition in the same workspace and record type. Archiving retains stored values. A compound membership key scopes personal views and cascades them when the membership is removed.

Merging runs under the account and organization locks, checks both record revisions, and preserves CRM references, activity rows, and file contents. Five permission mappings are added and backfilled. [Directory extensions](DIRECTORY_EXTENSIONS.md)

## Dashboard layouts

Migration `202612130001_dashboard_preferences` adds `DashboardPreference`, one optional row for each membership with the layout as JSON and a revision. The compound key and foreign key `(organizationId, membershipId)` tie it to one workspace and delete it with the membership. The migration only adds this table, so existing rows are not touched and no backfill is needed. The API validates the JSON on every read and write. [Dashboard architecture](DASHBOARD_ARCHITECTURE.md)

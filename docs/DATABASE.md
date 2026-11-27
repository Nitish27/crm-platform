# Database

PostgreSQL 17 with Prisma 7 and the PostgreSQL driver adapter. The initial schema models Phase 1 foundations; business endpoints are separate milestones.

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
```

User display name and avatar live on `User`, fulfilling the profile requirement without a redundant profile table. UUIDs identify entities; join tables use compound primary keys. Timestamps use PostgreSQL `timestamptz` and UTC.

## Tenant boundaries

`organizationId` is the canonical tenant key. Roles, memberships, teams, invitations, settings, and audit records are organization-owned. Composite unique keys on `(organizationId, id)` support composite foreign keys: membership → role, invitation → role/inviter membership, team membership → team/organization membership, and role permission → role.

These constraints reject cross-organization references even when the referenced UUID exists. They do not prevent an unscoped query from reading another organization's rows. Milestone 1.4 adds membership-derived tenant context, scoped organization queries and adversarial HTTP tests. Future modules must reuse that boundary. PostgreSQL RLS is deferred until its transaction and connection-pool strategy is explicitly designed.

`Session.activeOrganizationId` is nullable, indexed, and references the organization with `ON DELETE SET NULL`. It stores preference only; membership is checked on access. `OrganizationCreation` has account/request UUID primary key, unique organization FK and normalized request digest for safe concurrent creation retries. Creation/selection use the same account lock and active-session checks as credential changes. The directory's membership order is indexed by `(userId, createdAt, id)`. Migrations are additive; existing identities and sessions remain valid, with old selections initially null.

## Identity and deletion

Session, verification, and reset tokens are generated/hashed/consumed by the authentication module. Session/email credentials are SHA-256 digests in their token columns; passwords use salted Argon2id. Invitation operations remain in milestone 1.5. Expiry and user indexes support cleanup and active-session queries.

Milestone 1.3's additive `MailDelivery` migration provides a user-owned transactional outbox. Pending delivery content is encrypted with AES-256-GCM and erased after SMTP acceptance. Sent/next-attempt and user/kind indexes support leasing/retries and account-token replacement. A nonnegative-attempt constraint protects the retry counter. Account row locks plus conditional token updates serialize login/reset/verification and enforce single use. No tenant-schema constraints were changed.

Identity child records cascade when their user is deleted. Memberships and invitations restrict role deletion; team memberships cascade on removal of the associated membership/team. An invitation's inviter membership is restricted: membership removal must revoke/delete dependent invitations transactionally before removal. Audit actors are nullable so user deletion can preserve organization history. Organization deletion requires its eventual explicit product/retention policy; no deletion API is implemented.

## Migrations and seeds

`pnpm db:migrate` applies checked-in migrations without resetting data. Use `pnpm db:migrate:dev --name descriptive_name` for an intentional schema change. Review generated SQL. Never use `db push` or destructive reset as a production migration strategy.

Integration/browser tests use a distinct database whose name ends in `_test`. Development containers initialize `crm_test`; runners and browser cleanup refuse application database URLs before constructing a client. Cleanup targets only generated records belonging to the current test/run. There are no seeded demo accounts or reusable passwords; register through the real local flow and verify through Mailpit.

Browser cleanup identifies organizations through creation records owned by the current run's generated users, removes only those memberships/organizations, then removes those users. Integration tests track their own IDs. No database reset is required.

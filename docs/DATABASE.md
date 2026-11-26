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
  User ||--o{ EmailVerificationToken : verifies
  User ||--o{ PasswordResetToken : recovers
  User ||--o| UserPreference : configures
  Organization ||--o| OrganizationSetting : configures
  Organization ||--o{ AuditLog : records
```

User display name and avatar live on `User`, fulfilling the profile requirement without a redundant profile table. UUIDs identify entities; join tables use compound primary keys. Timestamps use PostgreSQL `timestamptz` and UTC.

## Tenant boundaries

`organizationId` is the canonical tenant key. Roles, memberships, teams, invitations, settings, and audit records are organization-owned. Composite unique keys on `(organizationId, id)` support composite foreign keys: membership → role, invitation → role/inviter membership, team membership → team/organization membership, and role permission → role.

These constraints reject cross-organization references even when the referenced UUID exists. They do not prevent an unscoped query from reading another organization's rows. Milestone 1.4 must establish membership-derived tenant context and scoped data access, with adversarial HTTP tests. PostgreSQL RLS is deferred until its transaction and connection-pool strategy is explicitly designed.

## Identity and deletion

Session, verification, reset, and invitation tokens store hashes only; generating, hashing, rotating, and consuming tokens is milestone 1.3/1.5 work. Expiry and user indexes support cleanup and active-session queries.

Identity child records cascade when their user is deleted. Memberships and invitations restrict role deletion; team memberships cascade on removal of the associated membership/team. An invitation's inviter membership is restricted: membership removal must revoke/delete dependent invitations transactionally before removal. Audit actors are nullable so user deletion can preserve organization history. Organization deletion requires its eventual explicit product/retention policy; no deletion API is implemented.

## Migrations and seeds

`pnpm db:migrate` applies checked-in migrations without resetting data. Use `pnpm db:migrate:dev --name descriptive_name` for an intentional schema change. Review generated SQL. Never use `db push` or destructive reset as a production migration strategy.

Integration tests use a distinct database whose name ends in `_test`. Development containers initialize `crm_test`; tests must refuse application database URLs. Demo users and credentials are deferred until the authentication flow is implemented, to avoid seeding insecure or unusable accounts.

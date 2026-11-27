# ADR 0004 — Membership-derived tenancy and onboarding

Date: 2026-11-27. Status: accepted within authorized milestone 1.4.

Use `organizationId` as the shared-schema tenant key. Store the selected organization on each server-managed Session with a nullable FK to Organization. Selection is a preference; verify membership on every protected tenant operation. An explicitly addressed view uses that ID only to look up the authenticated account's membership, then scopes the repository query by organization, membership and user again. Foreign/missing resources have the same 404 response. Do not infer tenancy from an unverified header, slug, browser storage, or client role/user fields.

Create organizations transactionally with an Owner role, owner membership, initial locale/time zone, an account-scoped request-id record and current-session selection. The unique `(userId, requestKey)` record stores a normalized request digest for safe replay and changed-input rejection. A minimal Owner role is necessary for the existing non-null membership-role relationship; full default roles, permissions, member management and invitations remain 1.5. Use the existing user lock and active-session recheck to serialize credential/creation/switch races.

Use bounded membership-directory pages/search, with an independently validated active membership summary and owner-checked cursor. Tenant response/query keys include authenticated account and organization IDs. Explicit reads preserve their requested scope across concurrent switches; switching cancels/removes prior tenant requests and revalidates the server selection. Other tabs receive only a change notification and refetch; no identity or tenant selection is persisted locally. Passive directory checks do not keep idle sessions alive.

Onboarding collects required workspace name/identifier and an optional defaulted time zone, then reviews before committing. It writes no partial organization. Login enters the workspace route, which sends accounts with no memberships to onboarding and accounts with lost selection to the directory. The initial home presents actual organization/membership data and completed initial checks; the full home, settings/audit and collaboration flows remain in later milestones.

Keep Prisma 7's installed transaction/client APIs and the existing compound constraints. RLS remains deferred to a designed transaction/pool strategy. This boundary introduces no CRM entity or CRUD feature.

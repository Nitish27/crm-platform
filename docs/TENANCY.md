# Tenancy and onboarding

Milestone 1.4 implements organizations (called **workspaces** in the interface), memberships, selection, onboarding, and scoped organization reads. React/Vite, NestJS, Prisma 7, PostgreSQL, and server-managed cookie sessions remain the stack. CRM features remain pending.

## Account and tenant boundaries

`SessionGuard` resolves a verified account and rejects expired, idle, or revoked sessions. `TenantGuard` then verifies an `OrganizationMembership` for that account and the addressed organization. It creates a read-only context containing `userId`, `organizationId`, and `membershipId`. The repository repeats all three predicates when loading a workspace view; it never loads that view by organization ID alone.

An organization ID, header, slug, cached selection, or browser state does not establish access. Missing and foreign workspace views/switches return the same generic 404. The account directory filters membership queries by `userId`, including cursor validation. Existing compound foreign keys still prevent references between organizations.

Milestone 1.5 extends this boundary with database-backed permissions, five default roles, invitations, member/team administration and transactional last-owner protection. Creation now initializes all five fixed roles/grants and assigns the creator Owner. Workspace summary reads require `organization.read` in both guard and data query. See [Authorization](AUTHORIZATION.md). The summary/checklist is deliberately small; the complete settings/audit/home milestone remains 1.6.

## Selection and sessions

`Session.activeOrganizationId` is a nullable preference with an organization foreign key and index. Each independent login has its own selection. Tabs sharing the same cookie share one server session. A new login selects the earliest membership; existing sessions with no selection choose explicitly. Deleting an organization nulls the preference. A directory read clears a lost membership's selection only if it still matches the ID that was checked, preserving concurrent switches.

Every tenant read rechecks membership. Explicitly addressed reads retain their organization scope even if another request switches the session concurrently. `/current` resolves the preference and then verifies membership. No browser storage contains the selected ID, identity or credentials.

Creation and switching lock the account row and recheck session validity inside their transactions. The final conditional session update also rejects expiry/revocation. This shares the existing credential-reset/revocation serialization boundary. Background directory/session polling does not extend the thirty-minute idle timeout; deliberate tenant access does. The existing eight-hour absolute session lifetime remains enforced.

## Creation and retry safety

Creation accepts a trimmed name (1–120 characters), lowercase unique identifier (3–80 characters, letters/numbers and single interior hyphens), optional valid time zone (UTC by default), and UUID `requestKey`. Reserved routing identifiers and unknown fields, including client-supplied users/roles, are rejected.

One transaction writes the organization, five default roles/grants, creator's Owner membership, initial locale/time-zone settings, idempotency record, and session selection. A slug collision rolls back and returns `SLUG_UNAVAILABLE` with a safe field message; no owning account is disclosed.

`OrganizationCreation` keys requests by `(userId, requestKey)` and stores a SHA-256 digest of the normalized name/identifier/time zone. Concurrent retries by the same account serialize on its account row. Matching requests return the same organization and select it again; changed details return `REQUEST_CONFLICT`. Replays require the original membership and cannot restore removed access. There is no automatic expiry of these small records yet.

The wizard keeps its request key and draft in memory. A lost network acknowledgement can be retried with the same key. Drafts survive review/back and context refreshes from another tab; reloading or leaving the route discards an unfinished draft. Only final creation writes data. The directory offers recovery if a request succeeded before the browser lost connectivity.

## HTTP contract

All paths below start with `/api/v1`. Responses are validated against `packages/contracts/src/organizations.ts`. Organization responses use `Cache-Control: no-store`, `Pragma: no-cache`, and `Vary: Cookie`. All mutations reuse exact Origin, JSON and session-bound CSRF checks from authentication. Get a current proof from `/auth/session`; send `X-CSRF-Token` with the session cookie. Swagger documents the endpoints in local nonproduction environments.

| Method/path                          | Behavior                                                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `GET /organizations`                 | Passive account-owned directory; `q` ≤100 characters, UUID `cursor`, `limit` 1–50 (default 20).    |
| `POST /organizations`                | Atomically create/select an owned workspace; safely repeat with the same request key; returns 201. |
| `PUT /organizations/active`          | Verify membership and select `organizationId` for this session.                                    |
| `GET /organizations/current`         | Return the selected membership-scoped view; no selection returns 409 `WORKSPACE_REQUIRED`.         |
| `GET /organizations/:organizationId` | Return that explicit membership-scoped view; missing/foreign IDs return 404.                       |

The directory orders by membership `createdAt` then `id`, with an index beginning with `userId`. Its cursor must belong to that account and match the current search; otherwise it returns a safe input error. Each query fetches at most the requested limit plus one. `total` counts matches, `nextCursor` identifies the next page, and `activeOrganization` is returned separately even when it is outside the search/page. The web requests twenty rows per page. Search uses the organization's name/identifier, case-insensitively.

## Browser flow and cache isolation

After sign-in, `/workspace` sends accounts without memberships to `/onboarding`. If memberships exist but selection is missing, it sends them to `/workspaces`. `/workspaces/new` creates another workspace. The directory searches/pages actual memberships; workspace home shows the actual name, identifier, role, member count, time zone, creation date, and initial completed checks. Sales metrics/activity are not fabricated.

The sidebar workspace menu and directory perform real switches. Account navigation still reaches security/session controls. Both creation steps use the existing branded layout, shared controls, validation, progress and heading focus. The menu uses Radix portals and nonmodal keyboard navigation, Escape/focus restoration, and contrast-safe highlighted labels.

Directory keys begin with `['organizations', userId]`; tenant views use `['tenant', userId, organizationId, 'summary']`. Switching serializes local actions/other-tab refreshes, hides tenant content, aborts/removes previous tenant and directory queries, and reloads the server directory after success or uncertain failure. Tenant GETs consume abort signals. Old in-flight responses cannot fill the new organization's key. Logout, reset, unauthorized responses, account changes and auth notifications clear private caches.

`BroadcastChannel` messages carry only `changed`. Other tabs fetch the actual server context; messages do not grant membership or transmit selected IDs. Directory reads also refresh on focus and every sixty seconds. Explicit workspace summaries do not continuously poll, so an inactive page cannot keep a session alive.

## Database and verification

Additive migrations introduce the selection FK, request records and membership-directory index. `pnpm db:migrate` applies them without resetting either database. Integration/browser runners require a decoded database name ending in `_test`. Browser cleanup first finds organizations created by the current run's generated users, deletes their memberships/organizations, then deletes those users. It never resets the database or removes unrelated workspaces.

Run the normal workspace checks, `pnpm test:integration`, `pnpm test:e2e`, and `pnpm test:e2e:preview`; exact final evidence is in [Progress](PROGRESS.md) and [Tenancy review](TENANCY_REVIEW.md). Tests use real local PostgreSQL/Redis/Mailpit. Targeted transport failures and a delayed response exercise recovery without pretending API success.

PostgreSQL RLS is deferred until its transaction/pool strategy is designed. Member administration is implemented in 1.5; workspace edit/delete, CRM and deployment endpoints remain absent. Future tenant modules must repeat these membership/scoping, permission, cache and mutation boundaries; existing schema constraints alone are insufficient.

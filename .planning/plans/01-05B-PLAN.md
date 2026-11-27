# Plan 1.5B — Invitation lifecycle and teams API

Requires 1.5A. Follow ADR 0005, existing mail encryption/lease and tenant/query/mutation patterns. Keep credentials out of API responses/logs and only use local Mailpit in tests.

## Task 1 — Invitations, verified acceptance and durable scoped mail

**Files:** apps/api/src/collaboration/{invitations.controller,invitations.service,invitation-acceptance.controller,invitation-acceptance.service}.ts; mail/{mail.service,invitation-mail}.ts; prisma schema/additive invitation-mail migration; auth rate-limit.ts; collaboration module/repository/contracts/integration fixtures and cleanup-e2e.ts.

**Action:** Test then implement authorized create/list/resend/revoke, seven-day fragment links and hash-only tokens, pending conflicts, eligibility checks and Redis throttles. Extend outbox with nullable organization/invitation/generation digest and compound FK/all-or-none constraint. Resend rotates secrets and cancels obsolete pending mail; revoke invalidates links. Revalidate pending generation and inviter's live tenant/grant/role authority before SMTP. Add session/CSRF-protected inspect/accept endpoints for matching verified email; lock recipient account then organization, recheck inviter authority and token state, consume once, create membership or retain existing role, and select the workspace. Existing account/email transport remains intact. Delete inviter-dependent invitations safely on member removal. No raw secret response, unauthenticated email enumeration or persistent browser credential storage.

**Verify:** pnpm test:integration; pnpm test; pnpm typecheck; pnpm lint; pnpm db:validate. Cases: wrong/unverified account, expiry/revoke/replay/resend, old-link invalidation, concurrent accepts, current inviter demotion/removal, role injection/foreign IDs, encrypted scoped outbox and actual Mailpit delivery, job cancellation and existing auth mail behavior. Expected: pass, with generated records scoped to this test run.

**Done:** real local invitation delivery and verified acceptance grant exactly the authorized membership once; stale/foreign/revoked credentials fail.

## Task 2 — Teams and scoped membership

**Files:** apps/api/src/collaboration/{teams.controller,teams.service,teams.repository}.ts; shared contracts, module and integration test.

**Action:** Implement bounded searched team list, details, paginated team members, create/edit/delete and idempotent add/remove existing organization memberships. Guard each permission and repeat membership/tenant predicates in queries/transactions. Validate unique team names and safe conflicts. Use compound references; team membership never grants workspace permissions. Reject cross-tenant team/member IDs and removed actors; cascade only scoped team memberships on deletion.

**Verify:** pnpm test:integration; pnpm test; pnpm lint; pnpm typecheck. Exercise every operation with permitted and forbidden roles, foreign IDs/cursors, strict invalid fields, duplicate names, assignment replay and cascade/removal. Expected: all pass, including auth/tenancy regressions.

**Done:** real team CRUD/details/assignment endpoints operate within verified tenant scope. Commit each task after checks.

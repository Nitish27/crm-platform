# Plan 1.5A — Permission foundation and members

Requires 1.4. Implements ADR 0005. User authorized milestone 1.5; proceed without another approval gate. Canonical patterns: explicit Nest injection and .js backend imports, strict shared Zod contracts, curated SafeProblem errors, Prisma transactions, membership-derived repository predicates; React Query server state and existing UI/forms later. Match organizations/auth controllers, services, guards, fixtures and frontend security/onboarding components. No dependency is required.

## Task 1 — Role mappings and permission boundary

**Files:** packages/contracts/src/{authorization,collaboration}.ts and index.ts; apps/api/src/authorization/{authorization.module,authorization.service,permission.guard,permission-policy,default-roles,collaboration-error,collaboration-transactions}.ts; apps/api/prisma/schema.prisma and new additive authorization migration; organizations service/controller/module; common configure-app and auth validation.

**Action:** Add eleven consumed permission keys and five documented default role mappings. Test first: new organizations have exactly five correctly mapped roles, Viewer cannot create teams or invite/change members, Admin cannot assign/manage Owners/Admins, and foreign role IDs never grant authority. Seed existing organizations without replacing membership/role IDs. Add a deny-by-default permission guard after session/tenant guards. Add transaction helper: acting-account lock → organization lock → active-session and current membership/grant check. All data queries retain organization and actor membership predicates; no client role/user field can establish authority. Keep organization.read on workspace views. Prepare strict member/invitation/team/list/access contracts and safe errors. Extend CSRF/no-store to /invitations.

**Verify:** pnpm --filter @crm/contracts build; pnpm test:integration (new HTTP cases fail before implementation then pass); pnpm db:validate; pnpm typecheck; pnpm lint; pnpm test. Expected: existing checks and new permission assertions pass; no reset or skipped constraint.

**Done:** existing Owner memberships preserved; new/backfilled roles and mappings match ADR; direct unauthorized HTTP requests fail independently of browser state.

## Task 2 — Scoped member management

**Files:** apps/api/src/collaboration/{collaboration.module,members.controller,members.service,collaboration.repository,collaboration-openapi}.ts; app.module.ts; test/collaboration.integration.spec.ts.

**Action:** Add passive access/capability and roles catalog endpoints; bounded searched member list with role, active status, team summaries and management capabilities; guarded role update and removal. Recheck live actor/grants in locked transactions; central assignment rules restrict peers/higher roles and Owner grants. Count Owners under organization lock; reject last-owner removal/demotion, including concurrency. Remove scoped team memberships and invalidate invitations before membership deletion; clear only that target user's selections for this organization. Do not revoke unrelated account sessions or touch foreign organizations. No custom-role editor/API.

**Verify:** pnpm test:integration; pnpm test; pnpm lint; pnpm typecheck. Cases: legitimate Owner/Admin operations, Member self-promotion denial, Admin peer/Owner/foreign-role denial, removed/demoted actor denied, forged tenant headers, scoped search/cursor, concurrent last-owner mutations, membership removal cleanup, inactive session recheck. Expected: all pass.

**Done:** member reads/changes/removal work through actual HTTP; last-owner/privilege and tenant boundaries are proven. Commit each task after passing checks.

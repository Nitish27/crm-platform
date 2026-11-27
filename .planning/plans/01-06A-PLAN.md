# Plan 1.6A — Settings APIs and persistence

Requires 1.5. User authorized execution; ADR 0006 and MASTER_SPEC define scope. Canonical patterns: explicit Nest injection/.js imports, strict Zod, SafeProblem, Prisma transactions, scoped repositories; organizations.service/controller/repository and members.service are siblings. No new dependency.

## Task 1 — Contracts, schema and account/General settings

**Files:** packages/contracts/src/{settings,audit,home,notifications}.ts and index/authorization/organizations contracts; apps/api/prisma/schema.prisma and additive migrations; apps/api/src/settings/{settings.module,account-settings.controller,account-settings.service,workspace-settings.controller,workspace-settings.service,settings-error}.ts; app.module/common/configure-app; web collaboration role labels; test/settings.integration.spec.ts.

**Action:** Write a failing real account settings read/save first, then implement strict profile/preferences/saved-appearance defaults with revisions/review timestamps. Add organization.update/audit.read for Owner/Admin additively. Implement scoped General read/save, slug conflict and stale revision recovery. Recheck active sessions under account lock; tenant mutations use account→organization/current grant helper. Extend CSRF/no-store to /settings. Reject supplied identity/role fields. Support only English formatting locales and valid IANA zones; no translation or credential-change implication.

**Verify:** Sequential pnpm db:generate; pnpm test:integration; pnpm db:validate; pnpm typecheck; pnpm lint; pnpm test. Expected: save/read, strict input, account/tenant isolation, CSRF, revoked grants/session and concurrent revision scenarios pass without resets.

**Done:** real settings persist, current permissions guard writes, stale saves preserve committed data and existing identities/roles migrate safely. Commit after checks.

## Task 2 — Notifications, checklist and home API

**Files:** apps/api/src/settings/{notifications.controller,notifications.service,home.controller,home.service}.ts; collaboration/teams.service; Prisma notification/dismissal models; shared contracts; test/settings.integration.spec.ts.

**Action:** Test then implement in-app alerts for new team assignments, consumed opt-out, scoped paginated reads and idempotent read acknowledgement. Add membership-scoped checklist skip/restore. Derive home counts/checklist/member summary from actual rows; recent audit integrates in 1.6B. Preserve idempotent assignment; no fake email preference or CRM count. Revalidate notification recipient membership/grants and constrain all references by organization.

**Verify:** pnpm test:integration; pnpm lint; pnpm typecheck. Expected: opt-out, duplicate assignment, removed team/member, foreign ID/cursor, passive idle and per-membership skip/restore pass.

**Done:** preferences affect a real notification channel and home/checklist use scoped server state. Commit after checks.

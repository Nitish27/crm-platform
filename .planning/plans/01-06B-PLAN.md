# Plan 1.6B — Transactional audit history

Requires 1.6A schema/contracts. Follow ADR 0006 and existing scoped API/Prisma patterns. Preserve credential boundaries and account→organization lock order.

## Task 1 — Closed writer and domain coverage

**Files:** apps/api/src/audit/{audit-events,audit-writer}.ts; auth/{auth.service,session.service,account-token.service}; organizations/organizations.service; collaboration/{members.service,invitations.service,invitation-acceptance.service,teams.service}; settings services; test/audit.integration.spec.ts.

**Action:** Write failing actual mutation→audit assertions before instrumenting each domain. Append typed allowlisted events inside each business transaction, in exactly one account/workspace scope, with safe snapshots and changed-field/role/count metadata. Cover implemented successful auth/security/settings/organization/people/invitation/team actions. No-op/replay emits no duplicate change event. Never log credentials, recipient emails, raw bodies or arbitrary metadata. Rejected operations create no success event; insertion failure must roll back domain writes.

**Verify:** pnpm test:integration; pnpm test; pnpm lint; pnpm typecheck. Expected: scope, safe payload, exactly-one/rollback/no-op and existing owner/auth/mail/tenancy regressions pass.

**Done:** relevant implemented actions produce truthful atomic history without credential exposure. Commit after checks.

## Task 2 — Scoped reader and home activity

**Files:** apps/api/src/audit/{audit.module,audit.repository,audit.controller}.ts; settings/home.service/module; audit contracts; test/audit.integration.spec.ts.

**Action:** Implement audit.read workspace history and account-owned personal history, bounded descending pages, search/action/date filters and scope/search-owned cursors. Repeat current membership/grants in count/data/cursor queries. Present human-readable catalog labels and sanitized metadata. Add at most five authorized recent workspace events to home. No audit update/delete endpoint or claim of privileged-database tamper resistance.

**Verify:** pnpm test:integration; pnpm lint; pnpm typecheck. Expected: Owner/Admin allowed; lower/removed/revoked actors denied; foreign scopes/cursors, filters/page boundaries and safe schemas pass.

**Done:** actual audit rows are searchable only by the correct account or tenant administrator, including home activity. Commit after checks.

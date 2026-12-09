# Plan 1.5D — Acceptance and handoff

Requires 1.5A/B/C. Complete only milestone 1.5; CRM and 1.6 remain pending.

## Task 1 — Security and full acceptance

**Files:** all changed source and focused API/browser tests; e2e cleanup/fixtures; docs/AUTHORIZATION_REVIEW.md.

**Action:** Review every new endpoint, permission, repository predicate, lock order, role-assignment/last-owner rule, invitation mail/consumption and browser cache/auth boundary. Resolve actual findings with reproduced regression cases. Verify runtime behavior, keyboard/axe/visual states and all existing shell/auth/tenancy flows. Test only generated records in validated _test databases; never reset. Sequentially run browser modes without rebuilding shared packages during a suite.

**Verify:** frozen offline install; pnpm db:validate; pnpm db:migrate; pnpm lint; pnpm typecheck; pnpm test; pnpm test:integration; pnpm build; pnpm test:e2e; pnpm test:e2e:preview; dependency audit; pnpm format:check; git diff --check; actual pnpm dev startup/readiness/OpenAPI smoke. Expected: pass and exact results recorded. Stop temporary app servers afterward; preserve infrastructure.

**Done:** every 1.5 requirement has integrated/negative-path evidence and review findings are resolved or explicitly scoped to later milestones without claiming release readiness.

## Task 2 — Documentation and committed continuation

**Files:** README.md; AGENTS.md; docs/{AUTHORIZATION,AUTHORIZATION_REVIEW,PROGRESS,ROADMAP,ARCHITECTURE,DATABASE,SECURITY,DEVELOPMENT,DESIGN_SYSTEM,TENANCY}.md; .planning/STATE.md; .planning/plans/01-05-SUMMARY.md.

**Action:** Document exact role mappings, central assignment restrictions, owner concurrency safety, invitation lifecycle/expiry/recipient identity/worker scoping, team semantics, cache/permission refresh and operational limits. Mark only 1.5 complete after verification; point next to 1.6 settings/audit. Record final checks and branch, keep old milestone summaries as history, commit reviewed changes and confirm clean project worktree. No remote push/deployment/paid resource or CRM implementation.

**Verify:** pnpm format:check; git diff --check; inspect status/log and document link accuracy. Expected: clean committed tree and accurate handoff.

**Done:** user can continue from reproducible documented state; CRM remains explicitly pending.

# Plan 1.6D — Acceptance and continuation

Requires 1.6A–C. Complete only 1.6; CRM and release milestone 1.7 remain pending.

## Task 1 — Review and full verification

**Files:** changed source/tests/migrations; docs/SETTINGS_AUDIT_REVIEW.md.

**Action:** Review every endpoint, revision/lock/grant predicate, audit event/metadata, notification boundary, preference load, cache/draft and checklist flow. Fix reproduced findings with regressions. Apply additive migrations without reset. Run root checks sequentially; never rebuild shared output during browser runs or run browser/integration workers together. Cleanup only generated records in validated test databases.

**Verify:** frozen offline install using existing cache; pnpm db:validate; pnpm db:migrate; pnpm lint; pnpm typecheck; pnpm test; pnpm test:integration; pnpm build; pnpm test:e2e; pnpm test:e2e:preview; dependency audit; pnpm format:check; git diff --check; actual pnpm dev/readiness/OpenAPI smoke. Expected: pass with exact counts recorded; temporary servers stopped and infrastructure retained.

**Done:** 1.6 requirements have meaningful positive/negative evidence; remaining production/release limits explicit.

## Task 2 — Documentation and committed handoff

**Files:** README/AGENTS; docs/{SETTINGS_AUDIT,SETTINGS_AUDIT_REVIEW,PROGRESS,ROADMAP,ARCHITECTURE,DATABASE,SECURITY,DEVELOPMENT,DESIGN_SYSTEM,AUTHORIZATION}.md; .planning/STATE.md; plans/01-06-SUMMARY.md.

**Action:** Document revisions, defaults, formatting, mandatory mail/real optional alerts, audit coverage/privacy/retention and checklist semantics. Mark only 1.6 complete after acceptance; preserve historical summaries and point to 1.7. Commit increments/final handoff and confirm clean worktree. No push/deployment/paid resource/CRM implementation.

**Verify:** formatting/whitespace/local links/status/log. Expected: accurate reproducible continuation and clean local branch.

**Done:** user can continue to 1.7 from committed verified state; CRM remains pending.

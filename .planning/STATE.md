# Execution state

Updated: 2026-12-08 (Asia/Kolkata).

- Phase **1 — SaaS foundation** passed local release validation through milestones **1.1–1.7**. Phase 2 includes milestones **2.1–2.5** through Directory extensions.
- Local branch is `feat/intelligent-workflow-automation`, based on `feat/deal-risk-analysis`. The GitHub repository is `git@github.com:Nitish27/crm-platform.git`. Keep `Nitish27 <Nthakur1990@gmail.com>` as author and committer. The latest published milestone is `feat/ai-meeting-intelligence` at `96942a9`.
- Settings and Audit is accepted locally. See [guide](../docs/SETTINGS_AUDIT.md), [review](../docs/SETTINGS_AUDIT_REVIEW.md), and [1.6 summary](plans/01-06-SUMMARY.md).
- [Release validation](../docs/RELEASE_VALIDATION.md) records **112** cases in each full baseline browser mode, **41** unit/HTTP, **84** integration, **26** final focused browser cases, 12 clean migrations, startup and OpenAPI smoke, and zero dependency advisories after patching. Production deployment checks remain open.
- Phase 3 includes milestones **3.1–3.5**. Phase 4 includes milestones **4.1–4.9**. Further milestones require explicit authorization. See [intelligent workflow automation](../docs/INTELLIGENT_WORKFLOW_AUTOMATION.md), [progress](../docs/PROGRESS.md), and [roadmap](../docs/ROADMAP.md).
- Preserve opaque verified sessions, exact-Origin/session CSRF, acting-account→organization locks, repeated current grants, central assignment/last-owner rules, compound tenant/recipient constraints and closed transactional audit metadata. Teams do not grant access.
- Keep identity/tokens out of browser persistence. Bind drafts to original revisions; retain same-scope General drafts through refresh, discard on actual scope/grant changes. Keep saved appearance defaults explicit and guard account-bound acknowledgements.
- Run root verification commands sequentially; generation/shared clean builds must not overlap browser suites. Integration and browser mail workers must not overlap on the shared test database. Validate decoded `_test` names and clean only generated IDs/run; no reset.

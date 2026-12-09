# Execution state

Updated: 2026-12-02 (Asia/Kolkata).

- Phase **1 — SaaS foundation** passed local release validation through milestones **1.1–1.7**. Phase 2 includes milestones **2.1–2.5** through Directory extensions.
- Local branch is `feat/crm-directory-extensions`, based on `feat/crm-activities`. The GitHub repository is `git@github.com:Nitish27/crm-platform.git`. Keep `Nitish27 <Nthakur1990@gmail.com>` as author and committer. The latest published milestone is `feat/crm-activities` at `32bd455`.
- Settings and Audit is accepted locally. See [guide](../docs/SETTINGS_AUDIT.md), [review](../docs/SETTINGS_AUDIT_REVIEW.md), and [1.6 summary](plans/01-06-SUMMARY.md).
- [Release validation](../docs/RELEASE_VALIDATION.md) records **112** cases in each full baseline browser mode, **41** unit/HTTP, **84** integration, **26** final focused browser cases, 12 clean migrations, startup and OpenAPI smoke, and zero dependency advisories after patching. Production deployment checks remain open.
- The next roadmap phase is **Phase 3 — Sales intelligence, automation, commercialization**. [Directory extensions](../docs/DIRECTORY_EXTENSIONS.md) records the closing Phase 2 workflows. [Activities](../docs/ACTIVITIES.md) documents timelines, tasks, tags, and files. [Deals and pipelines](../docs/DEALS_PIPELINES.md), [Leads and ownership](../docs/LEADS.md), and the [CRM directory](../docs/CRM_DIRECTORY.md) document current workflows. [Progress](../docs/PROGRESS.md) and the [roadmap](../docs/ROADMAP.md) have the handoff.
- Preserve opaque verified sessions, exact-Origin/session CSRF, acting-account→organization locks, repeated current grants, central assignment/last-owner rules, compound tenant/recipient constraints and closed transactional audit metadata. Teams do not grant access.
- Keep identity/tokens out of browser persistence. Bind drafts to original revisions; retain same-scope General drafts through refresh, discard on actual scope/grant changes. Keep saved appearance defaults explicit and guard account-bound acknowledgements.
- Run root verification commands sequentially; generation/shared clean builds must not overlap browser suites. Integration and browser mail workers must not overlap on the shared test database. Validate decoded `_test` names and clean only generated IDs/run; no reset.

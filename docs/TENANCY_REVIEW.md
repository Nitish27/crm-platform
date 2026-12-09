# Milestone 1.4 review

Date: 2026-11-27 (Asia/Kolkata). Scope: workspace tenancy and onboarding. Full authorization/teams, settings/audit and CRM remain pending. This review concerns the local implementation, not a deployed production release.

## Reviewed boundaries

| Surface                  | Verified implementation                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Shared contracts         | Strict normalized creation/selection/query inputs; bounded fields/page size, valid time zones, reserved identifiers and no injected role/user fields. Strict safe success views; curated organization problems.                                                                |
| Directory                | Verified account, user-owned membership filter on count/list/cursor, stable ordered pages, active membership separate from search/page, conditional stale-selection clearing, passive idle behavior.                                                                           |
| Creation                 | Account lock, transaction-time session check, atomic organization/Owner/membership/settings/request/selection, account-owned request digest/replay, safe rollback on identifier conflict.                                                                                      |
| Switching                | Session authentication, exact membership check, account lock/active-session recheck, conditional active-session update; independent sessions keep their own selection.                                                                                                         |
| Tenant reads             | Account guard before tenant guard; immutable membership context; actual repository query repeats user, membership and organization; missing/foreign safe 404. Explicit scope survives concurrent selection changes.                                                            |
| Cookie mutation boundary | Organization prefix shares the existing exact-Origin/JSON/signed session-CSRF middleware, no-store and Cookie variance. General safe-problem filter exposes only curated details.                                                                                              |
| Identity changes         | Login/logout/reset/401, account transitions and cross-tab auth notices remove private account/organization/tenant caches. Identity and selected IDs are not stored in browser storage.                                                                                         |
| Browser context changes  | Account/organization query keys, abort signals, serialized switches/refreshes, hidden old tenant content, server revalidation on success/uncertain failure, notification-only broadcasts.                                                                                      |
| Onboarding               | Details/review/back, optional defaulted time zone, field-focused conflicts, no partial persistence, stable request UUID on uncertain retry, draft retained above context refreshes.                                                                                            |
| UI/navigation            | Actual summary/count/role, real directory/search/pages, menu/home/account destinations, initial completed checks and explicit pending collaboration/CRM; no invented metrics or dead feature actions.                                                                          |
| Database/cleanup         | Nullable organization FK on session, account/request composite key, organization creation FK, membership directory index; additive migrations only. Test runners validate dedicated `_test` database names before connecting; cleanup scopes to generated users/organizations. |

Inspected new organization controller/service/repository/guard/error/module, changed auth/session/middleware/problem/validation code, schema and SQL, shared contracts, frontend API/query/synchronization/access/form/summary/directory/menu files, shell integration, and corresponding fixtures/tests. Reviewed route declarations and existing auth behavior around the new entry point. No new dependency, external vendor, reset, deployment, remote push or CRM endpoint was introduced.

## Findings resolved

- Added `(userId, createdAt, id)` membership index to support the directory's scoped ordering. It has a separate additive migration, preserving already-applied migration checksums.
- A highlighted workspace-menu role label measured 4.38:1 in the light theme. It now inherits the highlighted foreground; axe passes the open-menu state in both themes.
- The new workspace menu's default modal behavior hid focusable background content from assistive technology. Nonmodal Radix menu behavior preserves normal menu keyboard navigation, Escape and trigger restoration; no accessibility rule was disabled.
- Moving the creation wizard below a context-loading boundary discarded its draft when another tab switched workspaces. The new browser regression failed first; wizard state now lives above directory refreshes and passes on desktop/mobile.
- Extracting shared HTTP transport changed an established auth connection-error message. Restored the auth-specific text; the existing connection-recovery tests pass.
- Corrected the organization OpenAPI cookie-auth reference to use the existing declared scheme. Smoke validation checks all five operation security requirements.
- A deliberately lost successful creation acknowledgement can be retried using the same request UUID, producing exactly one workspace. A delayed response from the previous selected scope cannot replace the newly selected workspace.

## Evidence

- Unit/HTTP checks: 34 passing (18 API and 16 web).
- Integration acceptance: 28 passing, including independent request keys across accounts and repository predicate/revocation checks after the guard boundary.
- Browser development acceptance: 78 passing, desktop/mobile Chromium.
- Browser production-preview acceptance: the same 78 passing, desktop/mobile Chromium. A final shared 404 wording refinement passed two targeted error/logout cases in each mode.
- Frozen offline installation, schema validation, additive local migration deployment, lint, types and builds passed. Full-workspace dependency scan reports zero advisories.
- Tested WCAG A/AA rules pass in both themes, including onboarding/details/review, home, directory and open switcher. Keyboard focus/progress/menu behavior and 320px reflow are checked; desktop/mobile screenshots inspected.
- Development-server smoke passed: web/readiness/anonymous session 200, anonymous directory 401/no-store, four organization paths/five operations in Swagger. Every organization security reference resolves to the declared cookie scheme. Temporary servers stopped; formatting/whitespace checks passed. Handoff is recorded in the progress and milestone-summary documents.

See [Progress](PROGRESS.md) for final command results and [Tenancy](TENANCY.md) for endpoint/selection/retry semantics.

## Remaining scope

Milestone 1.5 adds complete role/permission mappings, guarded administration, invitations/membership lifecycle, teams and last-owner protection. Milestone 1.6 expands workspace home/settings/audit. Future tenant repositories and mutations must repeat this isolation/CSRF boundary. RLS, idempotency-record retention, production transport/proxy/SMTP validation, backup/restore, manual screen-reader checks and complete Phase 1 release validation are not claimed here. CRM features remain pending.

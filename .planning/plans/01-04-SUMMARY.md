# Summary: Phase 1, milestone 1.4 — Tenancy and onboarding

Status: complete with local verification. All three plan tasks delivered. Phase 1 as a whole remains in progress; CRM features remain pending.

## Results

Organizations and membership-derived context now support a real account-owned directory, atomic workspace creation, session-local switching and scoped workspace summaries. Creation includes necessary Owner bootstrap, initial settings and an account-scoped idempotency record. Transactions recheck session validity under the existing credential-revocation account lock. Tenant guard and repository independently enforce membership scope; safe 404s, cursor ownership and exact Origin/CSRF boundaries prevent cross-tenant and cookie-mutation bypasses.

The browser enters workspace home after login, sends accounts without memberships to two-step onboarding and sends accounts without selection to the directory. Actual memberships can be searched/paged and selected from the directory/menu. Real summaries and initial completed checks replace no pending CRM feature. Cache keys include account/organization; switching aborts/removes old requests and refetches server context across tabs. Wizard drafts/request UUIDs survive review/back, uncertain retries and context refreshes.

## Verified

- 34 unit/HTTP checks: 18 API and 16 web.
- 28 real PostgreSQL integration scenarios: 12 organization boundary, 9 auth/HTTP and 7 compound tenant-constraint cases.
- 78 desktop/mobile Chromium cases in Vite development and the same 78 with built production web assets and the compiled API. Final shared error-copy behavior also passed two targeted cases in each mode.
- Frozen offline install; Prisma 7 generation/validation; two additive migrations deployed to local application/test databases without reset; lint, strict types and builds; zero-advisory dependency scan; formatting and whitespace checks.
- Tested axe WCAG A/AA rules, keyboard form/progress/menu behavior, both themes, 320px reflow and desktop/mobile screenshot inspection.
- Real development startup: web/readiness/anonymous session 200, anonymous organization directory 401/no-store; all five organization operations documented with valid cookie-auth references.
- Temporary app servers stopped; existing local PostgreSQL/Redis/Mailpit retained. Test cleanup stays scoped to generated organizations/users from its own run.

## Review adjustments

Added a separate directory index migration; preserved already-applied SQL checksums. Fixed highlighted-menu contrast and nonmodal hidden-focus behavior. A failing browser regression drove lifting wizard state above context refreshes. Preserved existing auth connection-recovery text while sharing CSRF transport, made shared missing-item text suitable for both domains, and corrected the generated OpenAPI auth reference. No new dependency was required.

Commits: plan/ADR `f7786bb`; tenant API/contracts/migration/isolation `d44318e`; connected onboarding/workspaces/browser coverage `b19c2d6`; final acceptance/review/handoff committed separately.

## Continuation

Read [Progress](../../docs/PROGRESS.md), [Tenancy](../../docs/TENANCY.md), [Tenancy review](../../docs/TENANCY_REVIEW.md) and ADR 0004. Next is **1.5 — Roles, permissions and teams** when requested: full default roles/permission guards, invitations/membership administration, teams, privilege-escalation and last-owner checks. Full settings/audit/home remain 1.6; release acceptance remains 1.7. CRM/Phase 2, deployment, remote push and paid resources were not started.

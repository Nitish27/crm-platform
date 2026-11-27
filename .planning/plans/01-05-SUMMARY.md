# Summary: Phase 1, milestone 1.5 — Roles, permissions and teams

Status: complete with local verification. Plans 1.5A–D delivered. Phase 1 remains in progress; CRM remains pending.

## Results

Five organization-owned default roles now use eleven consumed database-backed permissions. Guards fail closed, repository reads repeat actor/grant scope, and mutation transactions recheck current session/membership/grants under acting-account→organization locks. Central assignment rules prevent privilege escalation and Admin peer/Owner management. Concurrent demotion/removal cannot remove the last Owner.

Members support searched/paged reads, eligible role changes and confirmed removal with scoped team/invitation/selection cleanup. Invitations have real seven-day email links, hash-only credentials, resend/revoke, matching verified recipient review/acceptance, conditional single consumption and existing-role preservation. Durable encrypted outbox jobs carry organization/invitation/generation scope and recheck current inviter authority before SMTP.

Teams support searched/paged CRUD, details and existing-member assignment/removal without granting organization permissions. Real Members/Teams/Roles screens use server capabilities, shared forms/portal confirmations, honest errors/retries and permission-aware sidebar/command navigation. Account/organization query keys, cancellation, notification-only cross-tab refresh and passive access checks preserve tenant and idle boundaries. Invitation context stays transient through SPA signup/sign-in.

## Verified

- **39 unit/HTTP checks**: 21 API and 18 web.
- **51 real database integration cases**: 22 collaboration, 13 organization, 9 auth/HTTP and 7 tenant constraints. All 22 collaboration cases also pass randomized, seed 1505.
- **94 desktop/mobile Chromium cases** in development and the **same 94 against production web assets**, with real local API/PostgreSQL/Redis/Mailpit.
- Frozen offline install from the existing pnpm cache; Prisma generation/validation; three additive migrations on application/test databases without reset; lint, strict types and builds; zero-advisory audit.
- Axe across tested rules in both themes, keyboard/focus/Escape, 320px reflow, focusable table scrolling and screenshot review of pages/dialogs.
- Actual development startup: web/readiness/anonymous session 200, seven collaboration reads 401/no-store, invitation inspection without CSRF 403/no-store; all 19 collaboration OpenAPI operations have declared cookie authentication and required mutation CSRF headers.
- Temporary app servers stopped; infrastructure remains healthy. Cleanup targets only current scenario/run records in validated test databases.
- Full-project formatting/whitespace and relative Markdown links across all 36 documentation files pass.

## Review adjustments

Integration scenarios now create independent accounts/memberships/organizations. Parallel owner removal, stale-session acceptance rollback and passive access checks extend the security evidence. Sequential relation reads avoid parallel PostgreSQL queries on one transaction client.

The first full browser run hit the real registration quota after 91 passing cases. Guarded CLI-only collaboration owner fixtures removed that setup bottleneck while preserving actual UI login/workspace creation and real registration/verification/mail in authentication and invitee signup journeys. Production rate limits and routes remain unchanged. Mobile team action spacing, picker footer visibility and keyboard table scrolling were corrected after visual/accessibility review.

Commits: plan/ADR `497fa69`; permission foundation `1a0a772`; members `75d4475`; invitations/mail `0d9af27`; teams API `f039118`; members/acceptance UI `7786e42`; teams/roles/navigation `2ead1ee`; security regressions `7533afd`. Final handoff committed separately.

## Continuation

Read [Progress](../../docs/PROGRESS.md), [Authorization](../../docs/AUTHORIZATION.md), [Authorization review](../../docs/AUTHORIZATION_REVIEW.md) and [ADR 0005](../../docs/adr/0005-authorization-collaboration.md). Next is **1.6 — Settings and audit** when requested; full release acceptance remains 1.7. Preserve existing auth/tenancy/permission/job/cache boundaries and sequential verification commands.

Fixed role definitions and identical current Member/Viewer read grants are intentional; CRM permissions, custom roles, settings/audit, RLS and retention/queue strategies remain separate work. Production transport/SMTP, backup/restore and manual screen-reader/zoom checks remain unverified. No deployment, remote push, paid resource or Phase 2 work occurred.

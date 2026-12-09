# Plan 1.5C — Collaboration interfaces

Requires 1.5A/B. Reuse WorkspaceAccess, scoped Query keys/cancellation, authenticatedMutation, React Hook Form/Zod, semantic styles and shared portal dialogs. No mock success, unused CRM controls or new packages.

## Task 1 — Members, invitations and acceptance

**Files:** apps/web/src/features/collaboration/{api,queries,collaboration-access,members-page,member-list,member-role-dialog,member-remove-dialog,invitation-form,invitation-list,invitation-actions,collaboration.css}.ts(x); features/invitations/{invitation-flow,accept-invitation-page}.ts(x); auth sign-in route; router/root layout/styles; e2e/{collaboration,invitation-acceptance}.spec.ts and auth-helpers.ts.

**Action:** Write a failing actual invite→matching verified recipient→accept→member journey. Build searched/paged members, safe role/removal confirmations, pending invitation management/resend/revoke and honest errors/retries. Derive action availability and assignable roles from server access/member capabilities. Owner assignments require explicit review; last-owner controls explain protection. Acceptance captures/clears fragment and retains transient context through SPA sign-in/up, verifies email, reviews workspace/role and confirms acceptance. Expose recovery through the original email/workspace directory after lost context/acknowledgement. Never store token/identity in browser storage. Revalidate scope and broadcast after acknowledged mutations; show permission loss instead of stale private content.

**Verify:** pnpm typecheck; pnpm lint; focused real API/Mailpit desktop/mobile browser tests. Cover email acceptance, sign-in/up continuation, wrong email, revoked/resend/replay, role changes, denied controls/direct routes, removal/last-owner confirmation, connection failures and tenant switch with dialogs open. Expected: no fake API success, role/grant changes apply live.

**Done:** Owner/Admin can manage eligible people and invitations; recipients join the proper workspace through actual email, and read-only roles have a working permitted view.

## Task 2 — Teams, role reference and navigation

**Files:** features/collaboration/{teams-page,team-details-page,team-form-dialog,team-delete-dialog,team-member-picker,roles-page,use-workspace-navigation}.tsx; app navigation/sidebar/command integration; e2e/{teams,collaboration-accessibility}.spec.ts.

**Action:** Build real team search/paging/create/edit/delete/details/add/remove members with contextual empty/error/loading and destructive confirmation. Display read-only default role/permission reference for roles.read. Add permission-aware sidebar and command destinations while preserving anonymous foundation navigation. Keep workspace selection server-owned; query keys account/organization-scoped and access refresh passive. Support keyboard/mobile, both themes and 320px reflow; no custom-role edit placeholders.

**Verify:** pnpm typecheck; pnpm lint; focused team/permission/navigation/browser tests and axe/screenshots. Check Manager actions, Member/Viewer readonly, cross-tab changes, dialog focus/Escape, validation/duplicate name and live removal. Expected: permitted paths work and unauthorized actions remain denied by API.

**Done:** all required team screens/actions and role reference are wired to real APIs, with actual permission-aware navigation. Commit each task after checks.

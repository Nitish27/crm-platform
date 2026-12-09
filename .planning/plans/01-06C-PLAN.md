# Plan 1.6C — Settings, audit and home interfaces

Requires 1.6A/B. Match feature-oriented React, shared transport, Query keys/cancellation, existing forms/dialogs/tokens and permission-aware navigation. Preserve anonymous Appearance.

Implementation note: existing workspace refreshes intentionally clear/remount tenant content. Preserve a General draft across same-scope refreshes by hoisting a transient draft reference above CollaborationAccess, keyed by account/organization/grant signature. Discard it for actual scope/grant changes. Keep revision in form state; never substitute a newly fetched revision into a stale draft. Reuse the existing hard cache-clearing boundary rather than weakening it.

## Task 1 — Personal/workspace settings and notifications

**Files:** apps/web/src/features/settings/{api,queries,settings-layout,profile-page,preferences-page,workspace-settings-page,settings-form-feedback,appearance-defaults,settings-synchronization,settings.css}.ts(x); features/notifications/{notification-center,notification-list}.tsx; app routes/navigation/account menu/header; appearance/security pages; e2e/settings.spec.ts.

**Action:** Write failing real profile/preferences/General browser journeys first. Build grouped settings, verified readonly identity, meaningful preferences and explicit saved appearance defaults. Preserve drafts after failures/refetch; focus invalid/conflicting fields and deliberately reload revisions. Apply saved defaults after account resolution without identity persistence; notification-only broadcasts refetch server state. Add actual notification center/read controls. General edits require current Owner/Admin grants; context switches close obsolete drafts. No unimplemented links or fake optional email channels.

**Verify:** pnpm typecheck; pnpm lint; focused desktop/mobile Playwright with real API/test DB. Expected: save/reload/cross-tab/account isolation, network/storage failure, revision conflicts, time formatting and notification opt-out/read flows pass.

**Done:** all displayed settings/actions have actual backend consumers and recovery. Commit after checks.

## Task 2 — Audit screens and home/checklist

**Files:** features/audit/{api,queries,audit-page,audit-filters,audit-list,audit.css}.ts(x); features/organizations/{workspace-page,workspace-overview,workspace-checklist,workspace-activity,workspace-people}.tsx; home queries; e2e/{audit,workspace-home,settings-accessibility}.spec.ts.

**Action:** Test then build account/workspace audit search/action/date filters, bounded paging, accessible timestamps and empty/error states. Add permitted navigation. Complete personalized home with actual member/team counts, people summary, authorized activity, quick actions and persisted optional-step skip/restore. Consume account locale/time zone. Verify keyboard/portal focus, both themes and 320px reflow/contained table scroll. Never fabricate CRM data or leak restricted audit through home.

**Verify:** focused browser suites, axe/screenshots; pnpm typecheck; pnpm lint. Expected: actual actions appear, lower-role access is denied, filters/paging/checklist/reload/home data work on desktop/mobile.

**Done:** integrated useful Phase 1 home and audit history preserve shell/auth/workspace/collaboration flows. Commit after checks.

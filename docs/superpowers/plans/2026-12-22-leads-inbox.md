# Leads inbox (slice 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Leads into the team's work list: new statuses that follow logged calls and meetings, disqualify reasons with scheduled reopening, workspace lead settings, an inbox with views, chips, board and preview, a drawer with duplicate warnings, and a lead page with a status path and history.

**Architecture:** `Lead` gains status time, first touch, disqualification and reopen columns; three tables hold sources, disqualify reasons and status history. One transition function (`moveLeadStatus`) is the only writer of status changes and is called by edits, batches, activities, the reopen runner and conversion. The list endpoint gains `view`, `queue` and `sort` on Prisma with native cursors; counts, matches and history are separate reads. The web gets a `features/leads` folder built from `@crm/ui`, following the Tasks page (address state, right-hand sheets, Move menus, drawers).

**Tech Stack:** NestJS, Prisma/PostgreSQL, Zod contracts, React with TanStack Router and Query, Vitest, Jest integration, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-leads-inbox-design.md`

## Global Constraints

- Statuses, in this order: `NEW, ATTEMPTING, CONNECTED, QUALIFIED, DISQUALIFIED, CONVERTED`. Labels: New, Attempting, Connected, Qualified, Disqualified, Converted. Open: the first four.
- Tenant key `organizationId` on every query; repeat `scopedOrganization(context, grant)` in every read; compound foreign keys `(organizationId, id)` for every new relation.
- Writes go through `CollaborationTransactions.run` behind the existing session, exact-Origin and CSRF guards.
- Audit with the closed writer inside the business transaction. New actions: `lead.status_changed` (resource `lead`) and `lead_settings.updated` (resource `organization`). Never put notes, names or sources in audit metadata.
- New grant `leads.configure`, "Manage lead sources, disqualify reasons and the response target", for OWNER and ADMIN only.
- Response targets, in minutes: `15, 30, 60, 120, 240, 1440, 2880`; default `60`.
- Default sources, in order: Website, Referral, Event, Outbound, Partner, Paid ads, Other. Name 1–100 characters, at most 50 entries.
- Default reasons, in order, with suggested reopen days: Not a fit (none), No budget (none), Bad timing (90), No response (30), Chose a competitor (none), Duplicate (none), Spam or invalid (none). Name 1–80 characters, suggested days 1–365, at most 30 entries, at least one active.
- Disqualify note at most 1,000 characters. Reopen date `YYYY-MM-DD`, from the workspace's today to two years (730 days) ahead.
- Batches: 1–50 leads, all or nothing. Counts stop at 1,000 (send 1,001 to mean "1,000+"). Matches: at most 3 leads and 3 contacts; phone matching needs 7 or more digits.
- Reopen limit: the third scheduled reopen does not reopen. Task titles exactly `Reconnect with {name}` and `Decide whether to keep {name}`, where name is first and last name joined by a space.
- Undo shows for 10 seconds.
- Migration name `202612220001_leads_inbox`. Apply it only to the `_test` database; the developer database is migrated by the owner.
- Controls come from `@crm/ui`; add any missing control there first. No hand-built selects, tables or date inputs.
- Commit as `Nitish27 <Nthakur1990@gmail.com>` (author and committer, via `git -c user.name=… -c user.email=…`), with no Co-Authored-By line.
- Run root verification scripts one at a time; never regenerate Prisma or rebuild shared packages while a browser suite runs.
- Single integration spec, from `apps/api`: `pnpm exec dotenv -e ../../.env -- sh -c 'DATABASE_URL=$TEST_DATABASE_URL NODE_ENV=test node --experimental-vm-modules node_modules/jest/bin/jest.js --config test/jest-integration.config.mjs --runInBand <pattern>'`. It does not migrate.
- Migrate the test database, from `apps/api`: `pnpm exec dotenv -e ../../.env -- sh -c 'DATABASE_URL=$TEST_DATABASE_URL node node_modules/prisma/build/index.js migrate deploy'`.

## Review Focus

1. **Workspace midnight:** a workspace in `Asia/Kolkata` at 20:00 UTC is already on the next day; Follow-up due and reopening must use that local day → tests in Task 6 (`counts follow-ups due by the workspace day`) and Task 7 (`reopens on the workspace's local date`).
2. **Same timestamps across a page boundary:** leads created by one CSV import share `statusChangedAt`; paging in Needs attention must not repeat or skip one → test in Task 6 (`pages through equal timestamps without repeats`).
3. **Letter case and spaces in sources:** `website` typed through the API saves as `Website`; renaming `Website` to `Web site` renames leads saved as `website` → test in Task 5 (`normalizes and renames sources regardless of case`).
4. **A bad lead inside a batch:** one converted lead, one stale revision or one lead from another workspace in a batch of three leaves all three unchanged → test in Task 3 (`changes a batch all or nothing`).
5. **A call dated before the lead existed:** first touch is the lead's creation time, not the earlier call time → test in Task 4 (`never dates first touch before the lead`).

---

### Task 1: Contracts

**Files:**

- Create: `packages/contracts/src/activity-outcomes.ts`, `packages/contracts/src/leads.ts`
- Modify: `packages/contracts/src/crm.ts`, `packages/contracts/src/activities.ts`, `packages/contracts/src/authorization.ts`, `packages/contracts/src/audit.ts`, `packages/contracts/src/crm-errors.ts`, `packages/contracts/src/index.ts`
- Test: `apps/api/src/crm/lead-contracts.spec.ts` (contracts has no runner of its own; the API unit suite runs it)

**Interfaces:**

- Produces in `activity-outcomes.ts`: `CALL_OUTCOMES`, `MEETING_OUTCOMES` (moved from `activities.ts`, which re-exports them).
- Produces in `crm.ts`:
  - `LEAD_STATUSES`, `OPEN_LEAD_STATUSES = ['NEW','ATTEMPTING','CONNECTED','QUALIFIED']`, `openLeadStatusSchema`, `leadStatusSchema`, `editableLeadStatusSchema` (all but CONVERTED), `LEAD_STATUS_LABELS`, `isOpenLeadStatus(status): boolean`.
  - `leadInputSchema.status = openLeadStatusSchema.default('NEW')`.
  - `leadDisqualificationInputSchema = { reasonId: uuid, note: text(1000) default '', reopenOn: 'YYYY-MM-DD' | null default null }`.
  - `leadUpdateSchema` adds `disqualification?`, refined: `status === 'DISQUALIFIED'` requires it (issue on `disqualification`, message "Choose a reason."); it is refused with any other status.
  - `leadViewSchema` adds `statusChangedAt: iso`, `firstTouchAt: iso | null`, `reopenCount: int`, `disqualification: { reason: {id,name} | null, note, reopenOn: date | null } | null`, `lastTouch: { kind: 'CALL' | 'MEETING', outcome: one of CALL_OUTCOMES/MEETING_OUTCOMES | null, direction: 'OUTBOUND' | 'INBOUND' | null, occurredAt: iso } | null`, `nextTask: { id, title, dueDate: date | null } | null`.
  - `LEAD_VIEWS = ['all','mine','unassigned','open','closed']`, `LEAD_QUEUES = ['first_touch','over_target','no_next_step','follow_up_due']`, `LEAD_SORTS = ['attention','newest','oldest']`; `leadQuerySchema` adds `view` (default `all`), `queue?`, `sort` (default `oldest`, today's order).
  - `leadListSchema` adds `today: date` and `responseTargetMinutes: int`.
- Produces in `leads.ts`:
  - `leadStatusBatchSchema = { leads: [{id, revision}] 1..50, status: editableLeadStatusSchema, disqualification? }` with the same refinement; `leadStatusBatchResultSchema = { updated: int }`.
  - `leadCountsQuerySchema = { q?, view (default 'mine'), owner?, status? }`; `leadCountsSchema = { views: Record<'mine'|'unassigned'|'open'|'closed', count>, queues: Record<LeadQueue, count>, statuses: Record<OpenLeadStatus, count> }`, `MAX_LEAD_COUNT = 1000`.
  - `leadMatchQuerySchema = { email?, phone?, firstName?, lastName?, companyName?, excludeLeadId? }`; `leadMatchesSchema = { leads: [{id, name, status, owner: {id,name} | null}] ≤3, contacts: [{id, name, company: string | null}] ≤3 }`.
  - `LEAD_STATUS_CAUSES = ['CREATED','MEMBER','ACTIVITY','REOPEN','CONVERSION']`; `leadHistorySchema = { changes: [{ id, from: status | null, to: status, cause, actorName: string | null, reason: {id,name} | null, at: iso }] }` (newest first, at most 100).
  - `LEAD_RESPONSE_TARGETS`, `DEFAULT_LEAD_SOURCES`, `DEFAULT_DISQUALIFY_REASONS: { name, suggestReopenDays: number | null }[]`.
  - `leadSettingsSchema = { revision, responseTargetMinutes, sources: [{id, name, archived}], reasons: [{id, name, suggestReopenDays, archived}] }`; `leadSettingsUpdateSchema = { revision, responseTargetMinutes: one of LEAD_RESPONSE_TARGETS, sources: [{ id?: uuid, name, archived }] ≤50, reasons: [{ id?: uuid, name, suggestReopenDays: 1..365 | null, archived }] ≤30 }`, refined: names unique ignoring case and outer spaces (issue path `['sources', i, 'name']` or `['reasons', i, 'name']`, message "Use a name only once."), at least one reason not archived (message "Keep at least one reason.").
- Produces in `authorization.ts`: `'leads.configure'` in `PERMISSION_KEYS` (OWNER and ADMIN get it through the existing filters; not in Manager, Member or Viewer lists).
- Produces in `audit.ts`: `'lead.status_changed'` ("Lead status changed", workspace, lead) and `'lead_settings.updated'` ("Lead settings updated", workspace, organization).
- Produces in `crm-errors.ts`: `LEAD_REASON_UNAVAILABLE`, `LEAD_SETTINGS_CONFLICT`, `LEAD_SETTINGS_IN_USE`.

- [ ] **Step 1: Write the failing tests** in `lead-contracts.spec.ts`: `requires a reason only when disqualifying` (update with DISQUALIFIED and no disqualification fails on `disqualification`; with QUALIFIED and a disqualification fails); `refuses a closed status on create` (`leadInputSchema` rejects DISQUALIFIED and CONVERTED); `rejects duplicate setting names ignoring case` (sources `Website` and `website` fail at `['sources',1,'name']`); `keeps one active reason` (all reasons archived fails).
- [ ] **Step 2: Run to verify they fail** — `pnpm --filter @crm/api test -- lead-contracts`. Expected: FAIL, missing exports.
- [ ] **Step 3: Implement the contracts** listed above; export `leads.ts` and `activity-outcomes.ts` from `index.ts`.
- [ ] **Step 4: Run the tests and `pnpm typecheck`.** Expected: tests PASS; typecheck reports only the API and web call sites that name `WORKING` or the old create status (fixed in Tasks 3, 8 and 9).
- [ ] **Step 5: Commit** — `feat(contracts): describe the leads inbox`.

### Task 2: Schema and migration

**Files:**

- Modify: `apps/api/prisma/schema.prisma`, `apps/api/src/organizations/organizations.service.ts`
- Create: `apps/api/prisma/migrations/202612220001_leads_inbox/migration.sql`, `apps/api/src/crm/lead-settings-defaults.ts`
- Test: `apps/api/test/leads-inbox.integration.spec.ts` (new file used by Tasks 2–7)

**Interfaces:**

- Produces (Prisma):
  - `enum LeadStatus { NEW ATTEMPTING CONNECTED QUALIFIED DISQUALIFIED CONVERTED }`; `enum LeadStatusCause { CREATED MEMBER ACTIVITY REOPEN CONVERSION }`.
  - `Lead` adds `statusChangedAt DateTime @default(now()) Timestamptz(3)`, `firstTouchAt DateTime? Timestamptz(3)`, `disqualifyReasonId String? Uuid`, `disqualifyNote String @default("") VarChar(1000)`, `reopenOn DateTime? Date`, `reopenCount Int @default(0)`, relation `disqualifyReason` to `LeadDisqualifyReason` on `(organizationId, disqualifyReasonId)`, `statusChanges LeadStatusChange[]`; indexes `(organizationId, status, statusChangedAt, id)`, `(organizationId, ownerMembershipId, status, statusChangedAt, id)`, `(organizationId, status, reopenOn)`.
  - `LeadSource { id, organizationId, name VarChar(100), position Int, archivedAt?, createdAt, updatedAt }`, unique `(organizationId, id)`, index `(organizationId, position)`.
  - `LeadDisqualifyReason { id, organizationId, name VarChar(80), suggestReopenDays Int?, position Int, archivedAt?, createdAt, updatedAt }`, unique `(organizationId, id)`.
  - `LeadStatusChange { id, organizationId, leadId, fromStatus LeadStatus?, toStatus LeadStatus, cause LeadStatusCause, actorMembershipId Uuid?, actorName VarChar(100)?, reasonId Uuid?, activityId Uuid?, createdAt }`; lead relation cascades; actor relation to `OrganizationMembership` `(organizationId, actorMembershipId)` with NoAction (cleared on member removal like activity authors — add to the existing removal clean-up); reason relation NoAction; index `(organizationId, leadId, createdAt, id)`.
  - `OrganizationSetting` adds `leadResponseMinutes Int @default(60)`, `leadSettingsRevision Int @default(0)`.
- Produces in `lead-settings-defaults.ts`: `createDefaultLeadSettings(tx, organizationId): Promise<void>`, inserting `DEFAULT_LEAD_SOURCES` and `DEFAULT_DISQUALIFY_REASONS` with positions 0..n; called by `OrganizationsService` right after `createDefaultRoles`.
- Migration SQL, in one transaction, in this order:
  1. Create the new enum `LeadStatusCause`, the three tables, constraints and indexes. Unique indexes `LeadSource_org_name_key ON (organizationId, lower(btrim(name)))` and the same for reasons. CHECKs: positions ≥ 0, suggest days 1–365, `reopenCount >= 0`, and `Lead_disqualification_check`: `status = 'DISQUALIFIED' OR (disqualifyReasonId IS NULL AND reopenOn IS NULL AND disqualifyNote = '')`.
  2. Convert `Lead.status` to text, update Working: `CONNECTED` when an activity on the lead has `(kind = 'CALL' AND outcome = 'CONNECTED') OR (kind = 'MEETING' AND outcome = 'HELD')`, otherwise `ATTEMPTING`. Drop and recreate `LeadStatus` with the six values, convert back, restore the `NEW` default. Recreate any index that Postgres dropped.
  3. Rewrite `Workflow.definition`: `jsonb_set(definition, '{trigger,status}', '"ATTEMPTING"')` where `definition->'trigger'->>'status' = 'WORKING'`.
  4. Add the Lead columns; `statusChangedAt = updatedAt`; `firstTouchAt = GREATEST(createdAt, MIN(occurredAt))` over member-authored CALL and MEETING activities.
  5. Insert defaults for every organization; then insert each organization's distinct non-empty lead sources not already present, ignoring case and outer spaces, using the most frequent spelling, ordered by use, up to 50 sources in total.
  6. Insert permission `leads.configure` and grant it to every OWNER and ADMIN role.

- [ ] **Step 1: Write the failing test** `seeds lead settings for a new workspace`: after `f.seed()`, the first workspace has 7 sources and 7 reasons in default order with Bad timing at 90 and No response at 30, and its OWNER and ADMIN roles hold `leads.configure` while MANAGER does not.
- [ ] **Step 2: Run it** with the single-spec command (Global Constraints), before migrating. Expected: FAIL.
- [ ] **Step 3: Check the Working mapping by hand before applying.** In the `_test` database, insert three leads with status `WORKING` in one throwaway organization: one with a connected call, one with a held meeting, one with only a no-answer call, plus a workflow whose trigger status is `WORKING`.
- [ ] **Step 4: Write the schema and migration; run `pnpm db:generate`, then the test-database migrate command (Global Constraints).** Expected: the three leads read CONNECTED, CONNECTED and ATTEMPTING; the workflow trigger reads ATTEMPTING; `firstTouchAt` is set on all three. Delete the throwaway organization. Record the result for `docs/PROGRESS.md`.
- [ ] **Step 5: Implement `createDefaultLeadSettings` and call it on workspace creation; run the spec.** Expected: PASS.
- [ ] **Step 6: Commit** — `feat(leads): add statuses, settings and status history to the schema`.

### Task 3: Status transitions, edits and batches

**Files:**

- Create: `apps/api/src/crm/lead-transitions.ts`, `apps/api/src/crm/lead-sources.ts`
- Modify: `apps/api/src/crm/leads.service.ts`, `apps/api/src/crm/leads.controller.ts`, `apps/api/src/crm/lead-lifecycle.ts`, `apps/api/src/directory/directory-csv.service.ts`, `apps/api/src/authorization/authorization.service.ts`
- Test: `apps/api/test/leads-inbox.integration.spec.ts`

**Interfaces:**

- Consumes: Task 1 schemas; Task 2 tables.
- Produces in `lead-transitions.ts`:
  - `type LeadActor = { membershipId: string; userId: string; name: string }`.
  - `moveLeadStatus(tx, input: { organizationId: string; lead: Lead; to: LeadStatus; cause: 'MEMBER' | 'ACTIVITY' | 'REOPEN' | 'CONVERSION'; actor: LeadActor | null; disqualification?: { reasonId: string; note: string; reopenOn: Date | null }; activityId?: string; reopened?: boolean }): Promise<Lead>`. Sets status, `statusChangedAt = now`, disqualification columns (set when `to` is DISQUALIFIED, cleared otherwise), `reopenCount + 1` when `reopened`, `revision + 1`; writes a `LeadStatusChange`; writes `lead.status_changed` audit when `actor` is set; enqueues `LEAD_STATUS_CHANGED` with the new status unless `to` is CONVERTED. Throws `LEAD_REASON_UNAVAILABLE` (409, "Choose a reason from the current list.") when the reason is missing, archived or in another workspace. Refuses a reopen date before the workspace day or past 730 days with `INVALID_INPUT` on `disqualification.reopenOn`.
  - `recordLeadCreated(tx, organizationId, lead, actor: LeadActor | null): Promise<void>` — history row `CREATED`, from null to the initial status.
  - `leadActor(tx, scope: CollaborationScope): Promise<LeadActor>`.
- Produces in `lead-sources.ts`: `normalizeLeadSource(tx, organizationId, source: string): Promise<string>` — returns the list spelling of an entry (archived or not) equal ignoring case and outer spaces, otherwise the trimmed input.
- Produces in `authorization.service.ts`: `AuthorizationService.permissions(context, tx): Promise<PermissionKey[]>` (the current member's grants, or `[]` when not a member).
- Changes:
  - `LeadsService.create` normalizes the source and calls `recordLeadCreated`. CSV lead rows do the same.
  - `LeadsService.update` routes a status change through `moveLeadStatus(cause 'MEMBER')`, after saving other field changes in the same update. Moving from DISQUALIFIED clears its fields. CONVERTED stays refused by `requireOpenLead`.
  - `LeadsService.convert` records its move with `cause 'CONVERSION'` through `moveLeadStatus`.
  - New `LeadsService.changeStatuses(scope, input: LeadStatusBatch): Promise<{ updated: number }>` and route `POST /organizations/:organizationId/leads/status` with `@RequirePermission('leads.update')`; reads every lead in the workspace first; any missing lead → 404, any converted → `LEAD_ALREADY_CONVERTED`, any stale revision → `CRM_RECORD_CONFLICT`; a lead already in the target status counts as unchanged and is skipped.

- [ ] **Step 1: Write the failing tests:**
  - `requires a current reason to disqualify`: PATCH to DISQUALIFIED without a reason → 400; with an archived reason → 409 `LEAD_REASON_UNAVAILABLE`; with a valid reason, note and a reopen date 30 days ahead → 200 with `disqualification.reason.name` and `reopenOn`.
  - `clears the disqualification when reopened by hand`: PATCH back to NEW → `disqualification` null, `reopenCount` 0.
  - `records every move in the history`: create, then ATTEMPTING, then DISQUALIFIED → three `LeadStatusChange` rows with causes CREATED, MEMBER, MEMBER and the member's name.
  - `changes a batch all or nothing` (Review Focus 4): three leads with one converted → 409 and none changed; one with a stale revision → 409 and none changed; one from the second workspace → 404 and none changed; three valid → `{ updated: 3 }`.
  - `lets only open statuses be created`: POST with DISQUALIFIED → 400.
  - Update the existing `leads.integration.spec.ts` assertions that send `WORKING` to send `ATTEMPTING`.
- [ ] **Step 2: Run** the single-spec command from Task 2 for `leads-inbox` and `leads`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces above.
- [ ] **Step 4: Run both specs.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat(leads): move statuses through one transition with reasons and batches`.

### Task 4: Moves and first touch from the activity log

**Files:**

- Create: `apps/api/src/crm/lead-touch.ts`, `apps/api/src/crm/lead-touch.spec.ts`
- Modify: `apps/api/src/activities/activities.service.ts`
- Test: `apps/api/test/leads-inbox.integration.spec.ts`

**Interfaces:**

- Consumes: `moveLeadStatus`, `leadActor`, `AuthorizationService.permissions`.
- Produces in `lead-touch.ts`:
  - `statusAfterActivity(current: LeadStatus, activity: { kind: RecordActivityKind; outcome: ActivityOutcome | null; source: ActivitySource }): LeadStatus | null` — pure; the rules in the spec's "Automatic moves".
  - `refreshLeadTouch(tx, organizationId: string, leadId: string): Promise<void>` — sets `firstTouchAt` to `GREATEST(lead.createdAt, MIN(occurredAt))` of member-authored CALL and MEETING activities, or null; does not change the revision.
  - `applyActivityToLead(tx, scope: CollaborationScope, activity: { id; leadId: string | null; kind; outcome; source }): Promise<void>` — refreshes first touch, and moves the status when `statusAfterActivity` returns one and the actor holds `leads.update`.
- Changes: `ActivitiesService.create` and `update` call `applyActivityToLead` for CALL and MEETING on leads; `remove` selects `leadId` and `kind` before deleting and calls `refreshLeadTouch` afterwards.

- [ ] **Step 1: Write the failing unit tests** in `lead-touch.spec.ts`: `moves New to Attempting after an unanswered call`; `moves to Connected after a connected call or held meeting`; `ignores wrong numbers, automation and closed or qualified leads`; `never moves a lead back` (CONNECTED + no-answer call → null).
- [ ] **Step 2: Write the failing integration tests:** `advances a lead from logged calls` (log NO_ANSWER → ATTEMPTING with history cause ACTIVITY and the activity id; edit it to CONNECTED → CONNECTED; revision rose each time); `leaves the status to members without lead updates` (a role with `activities.write` but not `leads.update`, made by editing a test role's grants, logs a connected call → status stays NEW, `firstTouchAt` set); `never dates first touch before the lead` (Review Focus 5: a call with `occurredAt` a day before the lead's creation → `firstTouchAt` equals `createdAt`); `recomputes first touch when a call is deleted` (two calls, delete the earlier → `firstTouchAt` is the later; delete both → null).
- [ ] **Step 3: Run** `pnpm --filter @crm/api test -- lead-touch` and the `leads-inbox` spec. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run both, plus `activity-log` and `activities` specs.** Expected: PASS.
- [ ] **Step 6: Commit** — `feat(leads): follow logged calls and meetings`.

### Task 5: Lead settings API

**Files:**

- Create: `apps/api/src/crm/lead-settings.service.ts`, `apps/api/src/crm/lead-settings.controller.ts`
- Modify: `apps/api/src/crm/crm.module.ts`
- Test: `apps/api/test/leads-inbox.integration.spec.ts`

**Interfaces:**

- Consumes: Task 1 settings schemas; `normalizeLeadSource`.
- Produces: `GET /organizations/:organizationId/lead-settings` (`leads.read`; members need the lists for forms) and `PUT` (`leads.configure`), both returning `leadSettingsSchema`. `LeadSettingsService.read(context)`, `LeadSettingsService.replace(scope, input)`.
- Rules for `replace`: revision must equal `leadSettingsRevision` (else 409 `LEAD_SETTINGS_CONFLICT`); every existing id must appear in the input (omitting one → 409 `LEAD_SETTINGS_IN_USE`, "Archive a choice instead of removing it."); an unknown id → 404; positions follow array order; `archivedAt` set or cleared; a renamed source renames `Lead.source` where `lower(btrim(source)) = lower(btrim(old name))` in the same transaction; audit `lead_settings.updated` once; revision + 1. Reads list archived entries too.

- [ ] **Step 1: Write the failing tests:** `lets only owners and admins change lead settings` (MEMBER PUT → 403; ADMIN PUT → 200; MEMBER GET → 200); `normalizes and renames sources regardless of case` (Review Focus 3: create a lead with source `website` → saved `Website`; rename Website to `Web site` → the lead reads `Web site`); `refuses removing a choice or reusing a name` (omit a reason → 409; two names `Event`/`event` → 400); `refuses a stale settings revision` → 409 `LEAD_SETTINGS_CONFLICT`; `hides another workspace's settings` (second workspace's id in path with first user's session → 404).
- [ ] **Step 2: Run the spec.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the spec.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat(leads): manage sources, reasons and the response target`.

### Task 6: Inbox reads: list, counts, matches and history

**Files:**

- Create: `apps/api/src/crm/lead-inbox.ts`
- Modify: `apps/api/src/crm/leads.repository.ts`, `apps/api/src/crm/leads.presenter.ts`, `apps/api/src/crm/leads.controller.ts`
- Test: `apps/api/test/leads-inbox.integration.spec.ts`

**Interfaces:**

- Consumes: Task 1 query and view schemas; `workspaceDay` from `activities/workspace-day.ts`.
- Produces in `lead-inbox.ts`:
  - `leadViewWhere(context, view: LeadView): Prisma.LeadWhereInput` — `mine`: owner is the member and status open; `unassigned`: no owner and open; `open`: open; `closed`: DISQUALIFIED or CONVERTED; `all`: nothing.
  - `leadQueueWhere(queue, { now: Date, responseMinutes: number, today: Date }): Prisma.LeadWhereInput` — `first_touch`: NEW; `over_target`: NEW and `createdAt < now − target`; `no_next_step`: open, not NEW, and no `recordActivities` with kind TASK and `completedAt` null; `follow_up_due`: open with such a task whose `dueDate <= today`.
  - `leadOrder(sort): Prisma.LeadOrderByWithRelationInput[]` — attention: status asc, statusChangedAt asc, id asc; newest: createdAt desc, id desc; oldest: createdAt asc, id asc.
- Changes:
  - `LeadsRepository.list` combines owner, status, search, view and queue, uses Prisma's native `cursor: { id }` with `skip: 1` (an unknown cursor still returns `invalidCursor()`), and returns `today` and `responseTargetMinutes`.
  - `presentLeads` adds the new view fields. `lastTouch` and `nextTask` come from one query each with `distinct: ['leadId']` over the page's ids, only when the member holds `activities.read`; otherwise null. `disqualification.reason` reads the reason name even when archived.
  - `GET /leads/counts` (`leads.read`) → `LeadsRepository.counts(context, query)`: each count is a Prisma `count` with `take: MAX_LEAD_COUNT + 1`. Queues and statuses count inside the requested view.
  - `GET /leads/matches` (`leads.read`) → `LeadsRepository.matches(context, query)`: open leads matching email (case-insensitive equality), phone digits (≥7, compared with `regexp_replace(phone, '\D', '', 'g')` through `Prisma.sql` scoped by organization), or first name, last name and company all equal ignoring case; contacts with the same email or phone only with `contacts.read`; excludes `excludeLeadId`; at most 3 each, newest first.
  - `GET /leads/:id/history` (`leads.read`) → newest first, at most 100; `actorName` is the stored copy, or "Automation" for REOPEN without an actor.

- [ ] **Step 1: Write the failing tests:** `filters by view and queue` (one lead per case across two owners and statuses; each view and queue returns exactly its leads); `counts follow-ups due by the workspace day` (Review Focus 1: workspace time zone `Asia/Kolkata`, freeze time is not available, so set a task due on the workspace's `today` returned by the list and one due tomorrow → `follow_up_due` counts 1); `pages through equal timestamps without repeats` (Review Focus 2: five leads with the same `statusChangedAt` set directly in the database, limit 2, three pages → five distinct ids in id order); `shows the last touch and next task only with activity access` (a VIEWER-like role without `activities.read` sees both null); `matches duplicates by email, phone or name and company` (each rule finds the lead; a converted lead is not offered; a contact appears only with `contacts.read`; another workspace's lead never appears); `lists a lead's status history newest first`.
- [ ] **Step 2: Run the spec.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the spec and `leads`, `directory`, `dashboard` specs.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat(leads): read the inbox by view, queue and sort`.

### Task 7: Scheduled reopening

**Files:**

- Create: `apps/api/src/crm/lead-reopen.runner.ts`
- Modify: `apps/api/src/crm/crm.module.ts`
- Test: `apps/api/test/leads-inbox.integration.spec.ts`

**Interfaces:**

- Consumes: `moveLeadStatus`, `workspaceDay`/`localDay`, `openWorkspace` from `organizations/workspace-state.ts`.
- Produces: `LeadReopenRunner` (`OnModuleInit` starts a 60-second unref'd interval; `OnModuleDestroy` waits for the run) with `flush(now = new Date()): Promise<number>` returning how many leads it handled.
- Rules: candidates are DISQUALIFIED leads with `reopenOn <= the UTC date of now + 1 day` in open workspaces, at most 100 per run, oldest date first. For each, in a collaboration-style transaction that locks the organization: re-read the lead; skip unless still DISQUALIFIED with the same `reopenOn` and that date is on or before the workspace's local day. The actor is the member recorded on the latest DISQUALIFIED history row, if still a member. With `reopenCount >= 2`: clear `reopenOn` (no revision change, no status move) and create the "Decide whether to keep" task. Otherwise `moveLeadStatus(to 'NEW', cause 'REOPEN', reopened: true)` and create the "Reconnect with" task. Tasks: kind TASK, source AUTOMATION, due the workspace day, assigned to the owner when the owner holds `activities.write` and `leads.read`, else unassigned; audit `activity.created` only with an actor.

- [ ] **Step 1: Write the failing tests:** `reopens due leads with a task for the owner` (status NEW, `reopenCount` 1, cause REOPEN, one open "Reconnect with Morgan Lee" task); `reopens on the workspace's local date` (Review Focus 1: workspace `Asia/Kolkata`, `reopenOn` = the workspace's today, `flush(now)` where now's UTC date is the day before → reopened); `leaves leads that changed or are not due` (date tomorrow; reopened by hand first; workspace suspended → untouched); `asks the owner to decide on the third reopen` (`reopenCount` 2 → stays DISQUALIFIED, `reopenOn` null, "Decide whether to keep Morgan Lee" task); `does not reopen twice` (two `flush` calls → one task).
- [ ] **Step 2: Run the spec.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the spec.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat(leads): reopen disqualified leads on their date`.

### Task 8: Ripple through the API, demo data and existing suites

**Files:**

- Modify: `apps/api/demo/demo-workspace.ts`, `apps/api/test/dashboard.integration.spec.ts`, `apps/api/test/workflows.integration.spec.ts`, `apps/api/src/workflows/ai-workflow-plan.ts` (status wording if it lists statuses), `apps/api/src/directory/natural-search.service.ts` (prompt wording if it lists statuses), `apps/api/src/collaboration/members.service.ts` (clear `LeadStatusChange.actorMembershipId` on member removal, keep the name)
- Test: existing suites

- [ ] **Step 1:** Replace `WORKING` in the demo seeder with a spread over ATTEMPTING and CONNECTED, give the demo workspace default lead settings, disqualify a few demo leads with reasons (one "No response" with a reopen date two weeks ahead), and write CREATED history rows for demo leads.
- [ ] **Step 2:** Update the dashboard and workflow integration tests to the new statuses; add `keeps the author name on status history after removal` to `leads-inbox` (remove member 1 after a move → `actorName` kept, `actorMembershipId` null).
- [ ] **Step 3: Run** `pnpm lint`, `pnpm typecheck`, `pnpm test`, then `pnpm test:integration`, one at a time. Expected: all PASS. Rerun a suite alone before blaming code if it times out, as `docs/PROGRESS.md` records.
- [ ] **Step 4: Commit** — `chore(leads): carry the new statuses through demo data and suites`.

### Task 9: Web data layer and shared lead parts

**Files:**

- Create: `apps/web/src/features/leads/leads-api.ts`, `apps/web/src/features/leads/lead-format.ts`, `apps/web/src/features/leads/lead-format.spec.ts`, `apps/web/src/features/leads/lead-status.tsx`, `apps/web/src/features/leads/lead-search.ts`, `apps/web/src/features/leads/lead-search.spec.ts`, `apps/web/src/features/leads/leads.css`
- Modify: `apps/web/src/features/crm/api.ts`, `apps/web/src/features/crm/queries.ts` (pass the new list params), `apps/web/src/app/router.tsx`

**Interfaces:**

- Produces in `leads-api.ts`: `leadInboxOptions(scope, params: { q, view, queue?, sort, owner?, status?, cursor? })` (infinite query keyed under `crmReadKey`), `leadCountsOptions(scope, params)`, `leadMatchesOptions(scope, input, enabled)`, `leadHistoryOptions(scope, id)`, `leadSettingsOptions(scope)`, `changeLeadStatuses(scope, input: LeadStatusBatch)`, `saveLeadSettings(scope, input: LeadSettingsUpdate)`.
- Produces in `lead-format.ts`: `waitText(minutes: number): string` ("6 min", "1 h 24 min", "3 d"; past 7 days `null` so the caller shows a date); `isOverTarget(lead, now, targetMinutes): boolean`; `lastTouchText(lastTouch): string` ("Call · No answer", "Meeting · Held"); `leadName(lead): string` (full name, else email, else phone, else "Unnamed lead"); `countText(n, locale)` ("1,000+" above 1,000).
- Produces in `lead-status.tsx`: `LEAD_STATUS_TONES: Record<LeadStatus, BadgeTone>` (NEW info, ATTEMPTING warning, CONNECTED accent, QUALIFIED success, DISQUALIFIED neutral, CONVERTED success); `LeadStatusBadge({ status })`; `LeadStatusPath({ status, size: 'compact' | 'full' })` as an `<ol>` with `aria-current="step"`; `LEAD_GUIDANCE: Record<OpenLeadStatus, { title: string; points: string[] }>` with the copy from the brief's record page (Connected: "Find out if there is a real need" with the three questions).
- Produces in `lead-search.ts`: `parseLeadSearch(raw): LeadSearch` with `view` (default `mine`; `owner=mine` → `mine`, `owner=unassigned` → `unassigned`), `queue?`, `sort` (default `attention`), `layout` (`list` | `board`, default `list`), `status?` (Home's link), `lead?` (uuid). The `/leads` route's `validateSearch` uses it.

- [ ] **Step 1: Write the failing Vitest tests:** `lead-format.spec.ts` — `writes waits as speech` (6 → "6 min", 84 → "1 h 24 min", 4320 → "3 d", 10081 → null); `names a lead without a name` (email fallback, then "Unnamed lead"); `caps counts` (1001 → "1,000+"). `lead-search.spec.ts` — `keeps Home's links` (`{owner:'unassigned',status:'NEW'}` → view unassigned, status NEW); `drops unknown values` (`view: 'x'` → mine).
- [ ] **Step 2: Run** `pnpm --filter @crm/web test -- lead-`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, plus `pnpm typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat(leads): add the web data layer and status parts`.

### Task 10: Settings → Leads

**Files:**

- Create: `apps/web/src/features/leads/lead-settings-page.tsx`, `apps/web/src/features/leads/lead-settings-page.spec.tsx`
- Modify: `apps/web/src/features/settings/use-settings-links.ts`, `apps/web/src/app/router.tsx`, `apps/web/src/app/navigation.ts`

**Interfaces:**

- Consumes: `leadSettingsOptions`, `saveLeadSettings`.
- Produces: route `/settings/leads`, link "Leads" in the Workspace settings group shown with `leads.read`; editing controls only with `leads.configure` (others see the lists read-only).
- Page: a Response target `SelectField` (labels "15 minutes", "30 minutes", "1 hour", "2 hours", "4 hours", "1 day", "2 days"), then Sources and Disqualify reasons as ordered lists with rename (`TextField`), Move up, Move down, Archive or Restore, and Add. Reasons also have a "Suggest reopening after" `SelectField` (None, 30, 60, 90, 180 days). One Save for the page; the draft keeps the revision it was loaded with (per AGENTS.md), keeps the draft on failure, and on `LEAD_SETTINGS_CONFLICT` says "Someone changed these settings. Reload to see their version." with a Reload button.

- [ ] **Step 1: Write the failing test** `lead-settings-page.spec.tsx`: `saves renamed sources with the loaded revision` (rename Website → "Web site", Save → request body has the original revision and the new name); `shows the lists read-only without the grant`.
- [ ] **Step 2: Run** `pnpm --filter @crm/web test -- lead-settings`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat(leads): add lead settings`.

### Task 11: Add and edit drawer with duplicate warning

**Files:**

- Create: `apps/web/src/features/leads/lead-drawer.tsx`, `apps/web/src/features/leads/lead-drawer.spec.tsx`
- Modify: `apps/web/src/features/crm/creatable-records.ts`, `apps/web/src/features/crm/lead-details-page.tsx`; delete `apps/web/src/features/crm/lead-form.tsx` once nothing imports it

**Interfaces:**

- Consumes: `leadSettingsOptions`, `leadMatchesOptions`, `createLead`, `updateLead`.
- Produces: `LeadDrawer({ context, lead?, close, initialName?, returnFocus?, onAdded? })` — same props as `LeadForm`, so Quick create keeps working.
- Drawer: `SheetContent side="right"` with `ui-sheet-header`, `ui-sheet-form` (body scrolls, footer fixed). Fields in order: First name, Last name, Email, Phone, Job title, Company, Source (`SelectField` of active sources, plus the lead's current source if missing), Status (`SelectField` of open statuses, default New; shown only when adding). Matches load 400 ms after email, phone or the name-and-company trio change; the notice reads "Possible duplicate:" followed by up to three links, each "{name} · {status label} · {owner or Unassigned}" for leads and "{name} · contact" for contacts. Footer: Cancel, "Save and add another" (adding only; keeps source and clears the rest), Save. A click beside the drawer does not discard input.

- [ ] **Step 1: Write the failing tests:** `warns about a lead with the same email` (mocked matches → notice with the link text "Dana Wells · Attempting · Priya Novak"; Save still enabled); `keeps the source after Save and add another`; `opens on First name`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement and switch Quick create and the lead page to `LeadDrawer`.**
- [ ] **Step 4: Run, plus the quick-create tests.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat(leads): add leads in a drawer that warns about duplicates`.

### Task 12: Status moves, disqualifying and Undo

**Files:**

- Create: `apps/web/src/features/leads/use-lead-status.ts`, `apps/web/src/features/leads/disqualify-dialog.tsx`, `apps/web/src/features/leads/disqualify-dialog.spec.tsx`

**Interfaces:**

- Consumes: `changeLeadStatuses`, `updateLead`, `leadSettingsOptions`.
- Produces:
  - `useLeadStatus(context)` → `{ move(leads: LeadView[], to: OpenLeadStatus): void; disqualify(leads: LeadView[], input: LeadDisqualificationInput): Promise<void>; pending: boolean }`. One lead uses PATCH; several use the batch. On success: toast "{name} moved to {status}" or "{n} leads moved to {status}" / "{name} disqualified" with an Undo action for 10 seconds that moves each lead back to its previous status (a disqualified lead returns to its earlier open status; undoing a reopen is not offered). On `CRM_RECORD_CONFLICT`: toast "Not changed: someone else changed {name} first." and refresh.
  - `DisqualifyDialog({ context, leads, close, returnFocus })`: `RadioGroup` of active reasons (required), `TextareaField` "Note" (optional, 1,000 max), `DateField` "Reopen on" with chips "In 30 days", "In 90 days", "Don't reopen"; picking a reason with a suggested delay fills the date; a line under the date says "On that day the lead returns to New, stays with {owner}, and gets a task to reconnect." Title "Disqualify {name}" or "Disqualify {n} leads".

- [ ] **Step 1: Write the failing tests:** `requires a reason`; `fills the reopen date from the reason's suggestion` (Bad timing → today + 90 days in the member's zone); `sends one batch for several leads`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat(leads): disqualify with a reason and undo status moves`.

### Task 13: The Leads page

**Files:**

- Create: `apps/web/src/features/leads/leads-page.tsx`, `apps/web/src/features/leads/lead-list.tsx`, `apps/web/src/features/leads/lead-board.tsx`, `apps/web/src/features/leads/lead-sheet.tsx`, `apps/web/src/features/leads/lead-bulk-bar.tsx`, `apps/web/src/features/leads/leads-page.spec.tsx`
- Modify: `apps/web/src/app/router.tsx` (route `/leads` renders the new page); delete `apps/web/src/features/crm/leads-page.tsx`

**Interfaces:**

- Consumes: Tasks 9, 11 and 12; `LogActivityDrawer` from `features/activities/log-activity-drawer.tsx` for Log call; the task drawer from `features/tasks/task-drawer.tsx` for Add task; `bulk` assign from `features/directory/api.ts`.
- Produces the page described in the spec's "The Leads page":
  - Header: "Leads", a summary line from the counts ("{n} of your leads wait for a first touch, {m} over the {target} target. {k} follow-ups due." — omit parts that are zero; omit the line while counts load), Add lead.
  - `Tabs` for views with counts; `FilterChip` for queues with counts; a removable chip "Status: {label}" when Home's `status` is in the address; search (`useSearchInput`); a `Menu` for sort ("Needs attention", "Newest", "Oldest"); `Segmented` List/Board.
  - List (`TableContainer` + `Table`): selection `Checkbox` column (with `leads.update`), Lead, Status, "Waiting or last touch", "Next step", Score, Owner (with `members.read`). Load more pages with the cursor. Empty states per view: Mine "No open leads are yours. New leads you add or are given appear here."; Unassigned "No unassigned leads."; Open "No open leads."; Closed "No closed leads yet."; with a chip or search: "Nothing matches. Clear the filter to see every lead in this view."
  - Board: four columns with status counts, cards (name, company, wait or next step, owner), a Move `Menu` per card listing the other open statuses and "Disqualify…"; dragging follows the Tasks board's pattern and calls the same move. Below 680 px, one column at a time with the columns as a `Segmented` above it.
  - Sheet: `lead` in the address opens `LeadSheet` on the right with the path, actions (Log call, Add task, Disqualify or Mark qualified; Convert for Qualified with `leads.convert`), contact details, next task, last touch, Open full page. Focus returns to the row on close.
  - Phone, below 680 px: views in a `Menu`, chips in one scrolling line, list rows folded to name, status and wait, no sideways page scroll.
  - Bulk bar when one or more are selected: "{n} selected", Assign (`crm.assign`), Change status (`Menu` of open statuses), Disqualify (opens the dialog for the selection), Clear. More than 50 selected → disabled actions with "Select up to 50 leads."

- [ ] **Step 1: Write the failing tests** in `leads-page.spec.tsx` with mocked API: `opens on my open leads with counts`; `filters by a chip and keeps it in the address`; `shows over target in words`; `moves a card with the Move menu`; `disqualifies the selection in one batch`; `keeps Home's status filter removable`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run all web tests.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat(leads): rebuild Leads as an inbox with views, board and preview`.

### Task 14: The lead page

**Files:**

- Create: `apps/web/src/features/leads/lead-history.tsx`, `apps/web/src/features/leads/lead-header.tsx`
- Modify: `apps/web/src/features/crm/lead-details-page.tsx`, `apps/web/src/features/crm/record-details.tsx` (accept a custom header slot if needed)
- Test: `apps/web/src/features/leads/lead-header.spec.tsx`

**Interfaces:**

- Consumes: `LeadStatusPath`, `LEAD_GUIDANCE`, `useLeadStatus`, `DisqualifyDialog`, `LeadDrawer`, `leadHistoryOptions`.
- Produces: `LeadHeader({ context, lead })` with the facts line ("Owner {name} · Added {date} · First response {wait} · Source {source} · Score {n}", leaving out unknown parts), actions (Log call, Edit, Disqualify or Reopen, Mark qualified, Convert), the full path and guidance for open statuses; a disqualified banner "Disqualified: {reason or 'No reason recorded'}" with the note, "Reopens {date}" and **Reopen now** (moves to New); `LeadHistory({ context, leadId })` listing "{from} → {to}" with "by {actorName}", "after a call" for ACTIVITY, "scheduled reopen" for REOPEN, the reason, and the time.

- [ ] **Step 1: Write the failing tests:** `shows guidance for the current status`; `offers Reopen now on a disqualified lead`; `marks the current step for assistive technology`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run all web tests.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat(leads): give the lead page a status path, guidance and history`.

### Task 15: Browser journeys, docs and verification

**Files:**

- Modify: `e2e/leads.spec.ts`, `e2e/workflows.spec.ts`, `e2e/ai-workflows.spec.ts`, `e2e/lead-scoring.spec.ts` (status names), `docs/LEADS.md`, `docs/AI_LEAD_SCORING.md` (if it names Working), `docs/WORKFLOW_AUTOMATION.md` (Working rewrite note), `docs/DESIGN_SYSTEM.md` (one line pointing to Leads), `docs/PROGRESS.md`, `docs/ROADMAP.md` (no new milestone; note the Leads rebuild under Phase 2 notes only if the file has such notes)
- Create: `docs/LEADS_DESIGN.md`, `docs/screenshots/leads-inbox.png`, `docs/screenshots/lead-page.png`

- [ ] **Step 1: Extend `e2e/leads.spec.ts`:** add a lead in the drawer and see the duplicate warning for a second one with the same email; log a no-answer call and see Attempting; disqualify with a reason and a reopen date; reopen by hand; move a card on the board with the Move menu; change the response target in Settings → Leads as an Admin; a Member sees the settings read-only. Run axe on the Leads page, the sheet, the drawer and the dialog in both themes and at 320 px with no sideways scroll.
- [ ] **Step 2: Run the browser suite** on spare ports if development servers occupy the usual ones (copy the config as `docs/PROGRESS.md` describes). Expected: PASS.
- [ ] **Step 3: Write the docs:** `LEADS_DESIGN.md` in the style of `TASKS_DESIGN.md` (what Leads is for, statuses, the page, the lead page, settings, phone, accessibility, what other products do, not built); `LEADS.md` updated permissions table (add "Manage lead settings": Owner, Admin) and API table; `PROGRESS.md` with every command actually run, the manual migration check from Task 2, and the reminder that the development database needs `pnpm db:migrate`. Take the two screenshots from the demo workspace.
- [ ] **Step 4: Run** `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `pnpm build`, one at a time. Expected: all PASS.
- [ ] **Step 5: Commit** — `docs(leads): describe the leads inbox` and `test(e2e): follow the leads inbox in browser journeys`.

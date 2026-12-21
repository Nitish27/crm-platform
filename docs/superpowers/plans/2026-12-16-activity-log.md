# Activity log Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Activity into the team's log: authors, calls and meetings, time of occurrence, day-grouped feed with filters, a details panel, a log drawer, and a richer record timeline.

**Architecture:** One table (`RecordActivity`) gains author, source, occurredAt, outcome, direction, duration and pinnedAt. The existing list endpoint gains filters and a related-records roll-up; a new counts endpoint feeds the chips. The web feature `apps/web/src/features/activities` is rebuilt from `@crm/ui` controls, following the Tasks page patterns (URL search state, right-hand sheets, infinite queries).

**Tech Stack:** NestJS, Prisma/PostgreSQL, Zod contracts, React + TanStack Router/Query, Vitest, Jest integration, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-activity-log-design.md`

## Global Constraints

- Tenant key `organizationId` on every query; repeat `activityScope(context)` in every read, including roll-ups.
- Writes go through `CollaborationTransactions.run` with the exact-Origin/CSRF boundary already on the controller.
- Audit: `activity.created` for each created row (call and its follow-up separately), `activity.updated` for edits and pins. Never log titles or bodies.
- Controls come from `@crm/ui` (FilterChip, Segmented, Menu, SheetContent, TextField, TextareaField, DateField, SelectField, Avatar/Person, Badge, Button, EmptyState, Skeleton, toast). No hand-built inputs.
- Call outcomes: `CONNECTED, LEFT_VOICEMAIL, NO_ANSWER, BUSY, WRONG_NUMBER`. Meeting outcomes: `HELD, NO_SHOW, RESCHEDULED, CANCELLED`. Labels: Connected, Left voicemail, No answer, Busy, Wrong number, Held, No-show, Rescheduled, Cancelled.
- Duration: integer minutes 0–1440, optional. occurredAt: not later than now + 5 minutes, not before 2000-01-01.
- Counts stop at 1,001; the UI shows "1,000+" above 1,000.
- Migration name `202612160001_activity_log`. Do not apply migrations to the developer database; integration tests migrate the `_test` database.
- Commit as Nitish27 with the email from earlier commits, no Co-Authored-By line.

## Review Focus

1. A company roll-up must never include a deal or contact activity the member cannot read (deals need `deals.read` + `pipelines.read`) → test in Task 3 (`rolls up related records only within current grants`).
2. Author name of a removed member must survive and must not link to another membership → test in Task 3 (`keeps the author name after the member is removed`).
3. A call whose follow-up is invalid must not be saved alone → test in Task 3 (`saves a call and its follow-up together or not at all`).
4. Day headings must agree with displayed times near midnight in non-UTC zones → test in Task 4 (`groups by the person's time zone across midnight`).
5. Pinning on a record with an already pinned note leaves exactly one pinned → test in Task 3 (`pins one note per record`).

---

### Task 1: Contracts

**Files:**

- Modify: `packages/contracts/src/activities.ts`

**Interfaces:**

- Produces:
  - `activityKindSchema` = `NOTE | TASK | TAG | FILE | CALL | MEETING`; `ACTIVITY_LABELS` adds `CALL: 'Call'`, `MEETING: 'Meeting'`.
  - `CALL_OUTCOMES`, `MEETING_OUTCOMES` (readonly tuples), `activityOutcomeSchema`, `ACTIVITY_OUTCOME_LABELS`, `callDirectionSchema` (`OUTBOUND | INBOUND`), `CALL_DIRECTION_LABELS`, `activitySourceSchema` (`MEMBER | AUTOMATION`), `MAX_ACTIVITY_COUNT = 1000`.
  - Input union adds `CALL` `{ record, title, body='', occurredAt, outcome: call outcome, direction, durationMinutes: int|null = null, followUp?: { title, dueDate } }` and `MEETING` (same without direction, meeting outcomes).
  - Update union adds `CALL`/`MEETING` (all fields optional + revision) and `NOTE.pinned?: boolean`.
  - `activityViewSchema` adds `author: { membershipId: uuid|null, name } | null`, `source`, `occurredAt` (iso datetime), `outcome` (nullable), `direction` (nullable), `durationMinutes` (nullable), `pinned: boolean`.
  - `activityQuerySchema` adds `author: 'me' | 'automation' | uuid`, `recordType`, `from`, `to` (iso datetimes on occurredAt), `outcome`, `related: 'true'` (requires record and recordKind company|contact), `pinned: 'true'`.
  - `activityCountsSchema` = `{ counts: Record<'ALL' | ActivityKind, int> }`; query = list query minus `kind`, `cursor`, `limit`, `sort`.
  - Types: `ActivityOutcome`, `CallDirection`, `ActivityCounts`, `ActivityCountsQuery`.

- [ ] **Step 1:** Add the schemas above. Outcome must match kind: refine CALL to `CALL_OUTCOMES`, MEETING to `MEETING_OUTCOMES`. occurredAt refine message: "Choose a time that has already happened."
- [ ] **Step 2:** `pnpm --filter @crm/contracts build && pnpm --filter @crm/contracts typecheck` (or the root `pnpm typecheck` later). Expected: success. Web/API type errors from exhaustive maps are fixed in later tasks.

### Task 2: Database

**Files:**

- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/202612160001_activity_log/migration.sql`

**Interfaces:**

- Produces Prisma fields on `RecordActivity`: `authorMembershipId String? @db.Uuid` (compound FK to membership, `onDelete: NoAction`), `authorName String? @db.VarChar(100)`, `source ActivitySource @default(MEMBER)`, `occurredAt DateTime @default(now()) @db.Timestamptz(3)`, `outcome ActivityOutcome?`, `direction CallDirection?`, `durationMinutes Int?`, `pinnedAt DateTime? @db.Timestamptz(3)`. Enums `ActivitySource`, `ActivityOutcome`, `CallDirection`; kinds `CALL`, `MEETING`.
- Indexes: `(organizationId, occurredAt, id)`, `(organizationId, authorMembershipId, occurredAt)`, and per parent `(organizationId, xId, occurredAt, id)` replacing the four `createdAt` parent indexes.

- [ ] **Step 1:** Write the schema change and migration. Backfill in SQL:
  - `occurredAt = createdAt`.
  - For each activity, the earliest audit row with `action IN ('activity.created','activity.conversation_summary_saved')` and `resourceId = activity.id` gives `actorUserId`/`actorName`; set `authorMembershipId` to that user's membership in the same organization (if any) and `authorName` to the user's current name, else `actorName`.
- [ ] **Step 2:** `pnpm db:generate`. Expected: client generated.

### Task 3: API

**Files:**

- Modify: `apps/api/src/activities/activity-presenter.ts`, `activities.service.ts`, `activities.repository.ts`, `activities.controller.ts`, `conversation-summaries.service.ts`, `activity-scope.ts`
- Create: `apps/api/src/activities/activity-filters.ts` (non-task filters and roll-up)
- Modify: `apps/api/src/workflows/workflow-runner.ts` (source AUTOMATION), `apps/api/src/directory/directory-actions.service.ts` (author on bulk tags), `apps/api/src/collaboration/members.service.ts` (clear author link on removal)
- Test: `apps/api/test/activity-log.integration.spec.ts`

**Interfaces:**

- Consumes: Task 1 schemas, Task 2 fields.
- Produces: `GET /organizations/{id}/activities/counts` → `activityCountsSchema`; list accepts the new filters; `sort=newest` orders by `occurredAt desc, id desc`.
- `authorFields(tx, tenant): Promise<{ authorMembershipId: string; authorName: string }>` in `activity-presenter.ts`, used by every member-created activity.

- [ ] **Step 1: Write the failing tests** in `activity-log.integration.spec.ts` (fixture `SettingsFixture`; actor 0 owner, actor 1 member):
  - `logs a call with outcome, direction, length and author` → POST CALL returns `author.name` = actor 0 name, `outcome: 'CONNECTED'`, `direction: 'OUTBOUND'`, `durationMinutes: 12`, `occurredAt` as sent; audit has one `activity.created` without the title.
  - `rejects an outcome from the other type and a future time` → MEETING with `CONNECTED` → 400; CALL with occurredAt now+1h → 400.
  - `saves a call and its follow-up together or not at all` → with `followUp: { title: 'Send pricing', dueDate }` creates a TASK assigned to the author on the same record; with `followUp.title: ''` → 400 and no CALL row exists.
  - `orders by when it happened and filters by author, type, period, outcome and record type` → a call logged with yesterday's occurredAt sorts after a note added now; `author=me`, `author=<membership>` (needs members.read), `author=automation`, `from/to`, `outcome=NO_ANSWER`, `recordType=deal` each narrow correctly.
  - `counts each type under the same filters` → counts endpoint returns `{ ALL, CALL, NOTE, ... }` matching the list totals for the same filters.
  - `rolls up related records only within current grants` → company timeline with `related=true` includes its contact's note and its deal's call; after removing `deals.read` from the member's role the deal's call disappears; without `related` only the company's own entries return; `related=true` with a lead → 400.
  - `pins one note per record` → pin A, pin B: only B has `pinned: true`; list with `pinned=true` returns B; pinning a CALL → 400 (schema).
  - `keeps the author name after the member is removed` → member 1 logs a note, owner removes member 1, note shows `author: { membershipId: null, name: <member 1 name> }`.
  - `marks workflow tasks as automation` → reuse an existing workflow fixture pattern from `workflows.integration.spec.ts` or create the row via the runner; `source: 'AUTOMATION'`, `author: null`.
- [ ] **Step 2:** Run `node --experimental-vm-modules apps/api/node_modules/jest/bin/jest.js --config apps/api/test/jest-integration.config.mjs --runInBand activity-log` with `DATABASE_URL=$TEST_DATABASE_URL` after `prisma migrate deploy` on the test database. Expected: FAIL.
- [ ] **Step 3:** Implement. Presenter maps author via `ownersFor` on `authorMembershipId` (live name) falling back to `authorName`. Service: create CALL/MEETING (+ follow-up in the same transaction), update CALL/MEETING fields, pin (unpin others on the same parent with `revision: { increment: 1 }`). Repository: filters, roll-up (`company`: own OR `contact.companyId` OR `deal.companyId`; `contact`: own OR `deal.contactId`), counts with `findMany({ take: MAX_ACTIVITY_COUNT + 1, select: { id: true } })` per kind in parallel.
- [ ] **Step 4:** Run the new spec and `activities`, `task-board`, `today`, `conversation-summary`, `workflows`, `directory`, `collaboration` integration specs. Expected: PASS.
- [ ] **Step 5:** Commit `feat(api): log calls and meetings with an author and time`.

### Task 4: Web foundations

**Files:**

- Create: `apps/web/src/features/activities/activity-time.ts` (+ `.spec.ts`), `activity-text.ts` (+ `.spec.ts`), `activity-search.ts` (+ `.spec.ts`)
- Modify: `apps/web/src/features/activities/api.ts`, `apps/web/src/app/router.tsx` (`validateSearch: parseActivitySearch`)

**Interfaces:**

- `zonedDay(iso: string, timeZone: string): string` (YYYY-MM-DD); `startOfZonedDay(day: string, timeZone: string): string` (ISO); `zonedInputToIso(local: 'YYYY-MM-DDTHH:mm', timeZone): string`; `isoToZonedInput(iso, timeZone): string`; `periodRange(period: 'today'|'7d'|'30d', now: Date, timeZone): { from: string }`.
- `activitySentence(a: ActivityView): string` verbs: "logged a call", "logged a meeting", "added a note", "uploaded a file", "added a tag", "created a task", "completed a task"; `outcomeTone(outcome): BadgeTone` (CONNECTED/HELD success; LEFT_VOICEMAIL/RESCHEDULED warning; NO_SHOW/CANCELLED/WRONG_NUMBER error; NO_ANSWER/BUSY neutral); `countText(n, locale)` → "1,000+" above 1,000; `loggedLater(a)` true when createdAt − occurredAt > 60 s.
- `ActivitySearch = { type?, people?: 'me'|'automation'|uuid, record?: kind, period?: 'today'|'7d'|'30d', outcome?, view?: 'compact'|'detailed', activity?: uuid }`; `parseActivitySearch(search)`.
- `activityFeedOptions(scope, filters)` (infinite), `activityCountsOptions(scope, filters)`, `logActivity`, `pinActivity(scope, activity, pinned)`.

- [ ] **Step 1:** Specs: `groups by the person's time zone across midnight` (2026-12-16T07:30Z in America/Los_Angeles → 2026-12-15; in Asia/Kolkata → 2026-12-16); `startOfZonedDay('2026-12-16','Asia/Kolkata')` → `2026-12-15T18:30:00.000Z`; round trip of zoned input; `countText(1001,'en')` → "1,000+"; `parseActivitySearch` drops unknown values.
- [ ] **Step 2:** `pnpm --filter @crm/web test -- activity`. Expected: FAIL, then implement, then PASS.

### Task 5: Activity page

**Files:**

- Create: `activity-feed.tsx` (day groups, Load more), `activity-row.tsx` (compact + detailed, hover actions), `activity-panel.tsx` (details sheet), `log-activity-drawer.tsx` (Call/Meeting/Note/File, edit mode, follow-up), `activity-filters.tsx` (chips, people, record, period, outcome menus, view switch), `remove-activity.tsx` (moved `RemoveActivity`)
- Modify: `activities-page.tsx` (page only), `activities.css` (rewrite), `apps/web/src/features/tasks/tasks-page.tsx` (import path of `RemoveActivity`), `apps/web/src/features/dashboard/workspace-widgets.tsx` (use occurredAt)
- Delete: `activity-item.tsx`, `activity-file-dialog.tsx`, `task-assignee-dialog.tsx`
- Test: `apps/web/src/features/activities/activities-page.spec.tsx`

**Interfaces:**

- Consumes: Task 4.
- `ActivityFeed({ context, filters, view, record?, onOpen })`, `LogActivityDrawer({ context, kind, record?, activity?, returnFocus, close })`, `ActivityPanel({ context, id, close, onEdit })`.

- [ ] **Step 1:** Component specs (mock `fetch` like `dashboard-page.spec.tsx`): renders day headings "Today"/"Yesterday"; compact is default and Detailed shows the note preview; chip counts render "1,000+"; clicking an entry opens a dialog named after its title; the log drawer submits a CALL body with `outcome`, `direction`, `occurredAt` and an optional `followUp`.
- [ ] **Step 2:** Implement. Tasks in the feed link to `/tasks?scope=all&task=<id>`. Phone: `@media (max-width: 680px)` filters collapse behind a Filters button.
- [ ] **Step 3:** `pnpm --filter @crm/web test`, `pnpm lint`, `pnpm typecheck`. Expected: PASS.
- [ ] **Step 4:** Commit `feat(activities): rebuild Activity as the team's log`.

### Task 6: Record timeline

**Files:**

- Create: `apps/web/src/features/activities/record-timeline.tsx` (moved out of `activities-page.tsx`)
- Modify: `apps/web/src/features/crm/record-details.tsx` (import)

- [ ] **Step 1:** Region "Activity timeline", heading "Activity". Composer: note button (accessible name "Add note", visible "Write a note about {name}…"), "Log call", "Log meeting", "Add task" (opens `ActivityForm` kind TASK), "Upload file", a More menu with "Add tag" and "Summarize conversation" (when available). Up next: open tasks for the record sorted by due, each with a "Complete task {title}" checkbox button and Undo toast. Pinned note card. Chips, a "Show related records" switch for company/contact (default on), view switch (default Detailed).
- [ ] **Step 2:** Spec in `activities-page.spec.tsx`: company timeline requests `related=true` and labels a deal entry "on {deal}".
- [ ] **Step 3:** Commit `feat(activities): show what is next and related activity on records`.

### Task 7: Demo data

**Files:** `apps/api/demo/demo-workspace.ts`, `apps/api/demo/content.ts`, `apps/api/test/demo-workspace.integration.spec.ts`

- [ ] **Step 1:** Set `occurredAt` equal to `createdAt` for seeded activities; set authors (record owner, else a seller chosen by index, not by the random generator); add deterministic calls and meetings with outcomes, directions and lengths for the last 14 days. Do not change the random sequence used for other data.
- [ ] **Step 2:** Extend the demo spec: the workspace has CALL and MEETING activities with authors. Commit `feat(api): seed calls and meetings in the demo workspace`.

### Task 8: Browser checks and docs

**Files:** `e2e/activities.spec.ts`, `e2e/collaboration.spec.ts`, `e2e/conversation-summary.spec.ts`, `e2e/deal-risk.spec.ts`, `e2e/sales-recommendations.spec.ts`, `e2e/directory-extensions.spec.ts`; `docs/ACTIVITIES.md`, new `docs/ACTIVITY_DESIGN.md`, `docs/INTEGRATIONS_REPORTING.md`, `docs/PROGRESS.md`, `README.md`

- [ ] **Step 1:** Update selectors to the new names; add a browser journey: log a call with a follow-up from the Activity page, see it under Today, open its panel, switch to Detailed, filter Calls.
- [ ] **Step 2:** Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, then `pnpm test:e2e` (sequentially; browser suite needs the developer servers stopped — ask first).
- [ ] **Step 3:** Docs with commands actually run and anything unverified. Commit `docs(activities): describe the activity log`.

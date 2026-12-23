# Progress

Updated 2026-12-23 (Asia/Kolkata).

## Current state

- Phase **1 — SaaS foundation** has passed local release validation, including milestones **1.1–1.7**.
- Phase **2 — Core CRM** includes Contacts and Companies, Leads and record ownership, Deals and pipelines, Activities, and **2.5 Directory extensions**.
- Working name: `crm-platform`; brand/domain remain undecided. Repository: [Nitish27/crm-platform](https://github.com/Nitish27/crm-platform).
- Phase **3 — Sales intelligence, automation, commercialization** includes milestones **3.1–3.5** through Platform administration.
- Phase **4 — AI-native CRM** through milestone **4.10** is merged into `main`. Milestone **4.11** is on `feat/mcp-integrations`, based on `main`.
- Source: [shared planning conversation](https://chatgpt.com/share/6b082f46-d708-83e8-a94a-206a6405e680), preserved in [MASTER_SPEC.md](MASTER_SPEC.md).

## Implemented functionality

The repository retains the React/Vite + NestJS/Prisma/PostgreSQL modular monolith, strict contracts/UI, semantic tokens, responsive shell, real verified opaque-session authentication, encrypted SMTP outbox, tenancy/onboarding, five default roles, invitations, member administration and teams. CRM/billing/AI are outside Phase 1.

Milestone 1.6 adds:

- Display-name editing with verified email read-only; account regional/notification preferences and explicit saved appearance defaults. Immediate anonymous/device appearance and security/session flows remain integrated.
- Workspace General identity/regional settings, thirteen consumed permissions and Owner/Admin organization.update/audit.read backfill. Independent settings revisions, safe stale/slug conflicts, same-scope draft retention and explicit successful reload before discard.
- Real recipient-owned team assignment notifications, effective future-alert opt-out, bounded/passive reads, idempotent acknowledgement and workspace-aware team opening. Mandatory account/invitation mail is unaffected.
- Transactional, closed audit actions/metadata and account/workspace XOR scopes. Safe snapshots, rollback on audit failure, no duplicate semantic no-ops/replays, scoped search/action/date/cursor readers and sanitized presentation.
- Grouped settings, personal/workspace history, permission-aware navigation and actual home counts/people, authorized max-five activity, quick actions and persisted optional checklist skip/restore. Regional formatting has real consumers.
- Original form revisions survive refetch; failed saves/reloads retain drafts. Actual account/workspace/grant changes discard obsolete state. Delayed appearance acknowledgements cannot populate another account's cache. No identity/token browser persistence.

## Leads inbox

On `feat/leads-inbox`, based on `feat/settings-audit`. This is slice 1 of the Leads product brief: Leads becomes the team's work list for new demand. See [Leads design](LEADS_DESIGN.md) and [Leads](LEADS.md).

- Statuses are now New, Attempting, Connected, Qualified, Disqualified and Converted. Working is gone: existing Working leads became Connected when they had a connected call or a held meeting, otherwise Attempting, and saved workflow triggers on Working became Attempting.
- Calls and meetings logged by a member move an open lead forward only (New to Attempting; New or Attempting to Connected), when the author can edit leads. First touch is stored on the lead and never dates before it.
- One transition function writes every status change, with a status history row, a `lead.status_changed` audit entry and "Lead status changed" workflows. Disqualifying needs a reason; a note and a reopen date are optional. A background job reopens leads on their date in the workspace's time zone, with a task for the owner, and stops at the third scheduled reopen.
- **Settings → Leads** edits the response target, sources and disqualify reasons, with a settings revision. A new grant, `leads.configure`, goes to Owners and Admins.
- The Leads page has views, chips, sort, a list and a board, a preview beside them, bulk moves of up to 50 leads (all or nothing), and Undo. Leads are added and edited in a drawer that names possible duplicates. A lead's page has a status path, guidance, a disqualified banner with **Reopen now**, and its status history.
- The API gains `view`, `queue` and `sort` on the lead list, `leads/counts`, `leads/matches`, `leads/status`, `leads/{id}/history` and `lead-settings`.
- One migration, `202612220001_leads_inbox`, has been applied to the local test database only. **The development database still needs `pnpm db:migrate`.** Until then its lead requests fail, because the development API runs the new client.
- The demo seeder spreads its 80 leads across the new statuses, with reasons, a reopen date and history.
- No package was added.

Before the migration ran on the test database, a throwaway workspace there held three Working leads and a workflow triggered on Working. The leads had a connected call, a held meeting, and only a no-answer call dated a day before the lead. They became Connected, Connected and Attempting, the trigger became Attempting, and the early call's first touch moved forward to the lead's creation time. Sources `' website '` and `'webinar'` (twice, against `'Webinar'` once) merged as expected. The workspace was then deleted.

The integration runner now uses one worker that is replaced past 1 GB (`--maxWorkers=1 --workerIdleMemoryLimit=1GB`) instead of `--runInBand`. With the new suite the full run ran out of memory at the 2,240 MB heap limit: each suite kept about 55 MB after garbage collection. Every spec passed when run alone, and suites still run one at a time.

From 2026-12-22 to 2026-12-23 these ran against local PostgreSQL, Redis and Mailpit:

| Command                 | Result                                                                     |
| ----------------------- | -------------------------------------------------------------------------- |
| `pnpm lint`             | Passed                                                                     |
| `pnpm format:check`     | Flags only this plan's git-ignored working notes, which are removed        |
| `pnpm typecheck`        | Passed                                                                     |
| `pnpm test`             | Passed: 60 API and 163 web                                                 |
| `pnpm test:integration` | Passed: 248, on the rerun described below                                  |
| `pnpm build`            | Passed                                                                     |
| Browser suite           | Passed twice: 201 desktop and mobile cases, and 1 skipped (touch dragging) |

The full browser suite passed once before and once after the phone list fix below. It ran from a temporary copy of the configuration on ports 4400 and 5400, because development servers were using the usual ones. `pnpm test:e2e` itself and `pnpm test:e2e:preview` were not run. Each task also ran its own unit or integration specs before its commit.

After the final review, the lead page keeps focus on its heading when a status move removes the button that had it, such as **Reopen now**. Then the web unit tests (164), type checking, lint and the 10 lead and scoring browser cases passed. One earlier run of those cases failed two desktop cases while the Mac slept for seven minutes, and the rerun passed. On the final tree, one `pnpm test` run failed five web cases this branch does not change: activities, dashboard, shared fields, app shell and command palette. Each failed when an element did not appear within the one-second lookup limit, while the load average was about 7 on 8 cores. The web tests then passed alone (164), and the next `pnpm test` passed (60 API, 164 web).

Integration runs that failed, with no code change before the next passing run:

- One full run failed one test in `today.integration`, a five-second timeout in its setup. The suite passed alone (5) and the next full run passed (248).
- One full run overnight failed 20 tests in 15 suites, all on five-second timeouts, and took almost five hours. The Mac had gone to sleep 122 times during it. The rerun, kept awake with `caffeinate -i`, is the result above.

Failures found and fixed on the way:

- On phones the lead list squeezed names to a few letters, and its Move column, still drawn in the rows, made the table scroll 54 px sideways inside its frame. The wait now folds under the name on phones, as Tasks does, and a browser check covers it at 320 px.
- The row checkboxes overlapped the names, because the shared checkbox column width beat the Leads column width in a fixed table layout.
- The lead page's header shared a class name with the Leads page header and took its smaller title.
- The browser journeys still used the old dialog labels, a lead created as Disqualified (now refused without a reason) and a score written "1 / 100" in the list (now the number alone, in a column for wide screens).

Not verified: Safari, Firefox, real phones, screen readers by hand, the production-preview browser suite, and the migration on the development database.

## Activity log

On `feat/activity-log`, based on `feat/app-shell`. Activity is now the team's log of what happened with customers. See [Activity design](ACTIVITY_DESIGN.md) and [Activities](ACTIVITIES.md).

- Calls and meetings can be logged with an outcome, a direction for calls and an optional length. Logging one can add a follow-up task in the same transaction.
- Every activity stores its author, a copy of the author's name, its source (a member or an automation) and when it happened. Other members' names follow the `members.read` grant. A removed member's entries keep the name. Existing activities take their author from the audit history.
- A record has at most one pinned note.
- **Activity** groups entries by day in the person's time zone. It has type chips with counts, People, Record, When and Outcome filters, Compact and Detailed views, a details panel and a **Log activity** drawer. The address keeps the filters.
- Record pages show a composer, Up next, the pinned note and the history. Companies and contacts include their related records' activity, with a switch to leave it out.
- The API gains list filters, `activities/counts`, calls and meetings on create and update, and note pinning. One additive migration, `202612160001_activity_log`, has been applied to the local test database only. **The development database still needs `pnpm db:migrate`.** Until then its activity requests fail, because the development API already runs the new client.
- The demo seeder adds 36 calls and meetings by named teammates over 14 days.
- No package was added.

From 2026-12-16 to 2026-12-21 these ran against local PostgreSQL, Redis and Mailpit:

| Command                 | Result                                                               |
| ----------------------- | -------------------------------------------------------------------- |
| `pnpm lint`             | Passed                                                               |
| `pnpm format:check`     | Passed, after formatting this branch's plan and design notes         |
| `pnpm typecheck`        | Passed                                                               |
| `pnpm test`             | Passed: 52 API and 127 web                                           |
| `pnpm test:integration` | Passed on the fourth full run: 221, with 10 for the activity log     |
| `pnpm build`            | Passed                                                               |
| Browser suite           | Passed: 197 desktop and mobile cases, and 1 skipped (touch dragging) |

The browser suite ran from a temporary copy of the configuration on ports 4400 and 5400, because development servers were using the usual ones. `pnpm test:e2e` itself and `pnpm test:e2e:preview` were not run.

Three earlier full integration runs failed. The first overlapped with a screenshot server of this work, still running against the test database, and its demo workspace. With the server stopped and its data removed, the second failed 3 tests and the third failed 1, all on five-second timeouts in setup or in the collaboration, workflow and demo workspace suites. Those runs took 35 and 8 minutes, against under 3 for the run that passed. Each failing suite passed when run alone: collaboration 22, workflows 10 and demo workspace 5. No code changed between the failed runs and the passing one.

Failures found and fixed on the way:

- The log drawer sent its record with a name, which the strict request schema rejected. A web test caught it before any browser run.
- The log drawer focused the type switch in its header instead of its first field, which the old note dialog had focused. A test covers it.
- On phones, the one-line type chips stretched a record's activity section to 557 px at a 320 px width. Mobile Chrome then zoomed out, and the drawer's scrolling body covered its buttons. The browser reflow check caught it.
- In Detailed view, a row's hover actions covered the "logged" time beneath it.

Not verified: Safari, Firefox, real phones, screen readers by hand, the production-preview browser suite, and the migration on the development database.

## Tasks board

On `feat/app-shell`. Tasks is now a board and a list, in place of one list with a status menu.

- A task has a status (To do, In progress, Waiting, Done) and a priority (High, Normal, Low). Done is still the completion time, so Home, deal warnings and reports are unchanged.
- Tasks can be grouped by status, due date or assignee, for oneself or everyone, with search and three quick filters. The address keeps the view.
- Cards move by dragging or by menu, with Undo. A task opens in a panel beside the board, and **Add task** opens a drawer in the same place. Phones show one column at a time.
- Two read endpoints, `activities/tasks/summary` and `activities/{id}`, new task filters on the activity list, and one additive migration, `202612140001_task_board`. It has been applied to the local development and test databases only.
- New shared component: `FilterChip`. No package was added.

See [Tasks design](TASKS_DESIGN.md) and [Activities](ACTIVITIES.md).

On 2026-12-14 and 2026-12-15 these ran against local PostgreSQL, Redis and Mailpit:

| Command                 | Result                                                               |
| ----------------------- | -------------------------------------------------------------------- |
| `pnpm typecheck`        | Passed                                                               |
| `pnpm lint`             | Passed                                                               |
| `pnpm format:check`     | Passed                                                               |
| `pnpm test`             | Passed: 52 API and 110 web                                           |
| `pnpm test:integration` | Passed: 210, with 7 for the board                                    |
| `pnpm build`            | Passed                                                               |
| Browser suite           | Passed: 191 desktop and mobile cases, and 1 skipped (touch dragging) |

The browser suite ran from a temporary copy of the configuration on other ports, because development servers were using the usual ones. `pnpm test:e2e` itself and `pnpm test:e2e:preview` were not run.

The **Add task** drawer replaced a form inside the column on 2026-12-15, after the runs above. Since then:

- Type checking, lint, formatting and the 110 web unit tests passed.
- The task, activity, Home, dashboard, recommendation and interface kit browser specs ran on desktop and mobile. One task case failed, which exposed the quick-choice defect below. After the fix, the affected task cases passed five times each on both.
- The full browser suite then passed on the committed code: 195 desktop and mobile cases, and 1 skipped (touch dragging). It ran from a temporary copy of the configuration on other ports, as above.
- The integration tests and the build were not rerun after the drawer, which changed only the web app.

Failures found and fixed on the way:

- The list was wider than a 320 px screen, because of a hidden label in its table.
- The new tests pushed the suite past 150 sign-ins, the API's limit for 15 minutes. The task, activity, Home, deal, lead and contact specs now share a sign-in through `freshWorkspace`. The limit is unchanged.
- Two quick choices on the page, such as **All** and then **Due date**, could bring back the filter just removed. Each address is now built from the newest one, and a test covers it.
- A task test compared UTC dates with a workspace on India time, and failed after midnight. Shared test workspaces now use UTC.

One full integration run had four failures in the demo workspace suite, whose setup passed its five-second limit. The full rerun passed with no change.

Not verified: Safari, Firefox, real phones, and screen readers by hand.

## Browser suite timeout fix

On 2026-12-13 one of two CI runs on `b3a7748` failed `pnpm test:e2e` in the viewer invitation journey (`e2e/collaboration.spec.ts`), which used the default 30-second limit. It now allows 90 seconds; no application code changed.

Run locally: the full development browser suite before the change, without retries and under CPU load (180 passed); the journey under heavier load, which timed out at 30 seconds on desktop and mobile before the change and passed on both in about 34 seconds after it. The production-preview suite was not rerun.

## Sales dashboard on Home

On `feat/app-shell`. Home is now a sales dashboard with four views: Overview, Team, My work and Workspace. It replaces the Home described in part 2 below.

- Period presets and custom ranges, five comparisons, and filters for currency, pipeline, team and owner, all kept in the address.
- Eleven key numbers, won value against target and an earlier period, forecast, open pipeline, lead funnel, lead sources, team results, deals that need attention with the action that fixes each one, the member's priorities, and findings from fixed rules.
- The records behind a number open in a panel. Each member can arrange, resize and reset their own layout, by pointer or keyboard.
- Nine read endpoints and one write under `organizations/{organizationId}/dashboard`, and one additive migration, `202612130001_dashboard_preferences`.
- New shared components: `TimeChart`, `Sparkline`, `BarList`, `ProgressBar`, `Segmented`, `InfoTip` and a side panel. No package was added.

See [Dashboard design](DASHBOARD_DESIGN.md), [Dashboard architecture](DASHBOARD_ARCHITECTURE.md) and [Metric definitions](METRIC_DEFINITIONS.md).

On 2026-12-13 these ran against local PostgreSQL, Redis and Mailpit:

| Command                 | Result                                 |
| ----------------------- | -------------------------------------- |
| `pnpm typecheck`        | Passed                                 |
| `pnpm lint`             | Passed                                 |
| `pnpm format:check`     | Passed                                 |
| `pnpm test`             | Passed: 52 API and 98 web              |
| `pnpm test:integration` | Passed: 203, with 17 for the dashboard |
| `pnpm build`            | Passed                                 |
| `pnpm test:e2e`         | Passed: 180 desktop and mobile cases   |
| `pnpm test:e2e:preview` | Passed: 180                            |

The first browser run found two accessibility defects that the visual review had missed, both fixed: links inside notes differed from the text only by color, and the loading state of the key numbers broke its list. Reading the code again found two more in the records panel, also fixed, each with a test that failed first: closing days used the member's time zone instead of the workspace's, and loaded records stayed visible after access was refused. Repeating the dashboard specs found one more: for one frame after the window narrowed, a chart could make the page scroll sideways.

The first integration run had one failure, a setup step that passed its five-second limit while the laptop was asleep. The full rerun passed.

The browser suite had also grown past the API's limit of 150 sign-ins in 15 minutes. The limit is unchanged; the new specs share one sign-in for each device. [Development](DEVELOPMENT.md#checks)

Every view was reviewed in Chromium in both themes with the demo workspace, at 1440×900 and 390×844, and Overview also at 1920×1080, 1280×800 and 768×1024. A synthetic workspace with 100,000 deals and 100,000 leads loaded Overview in about 1.0 second.

Known limits: stage changes and past pipeline values are not stored, so there is no time in stage and no change for open pipeline. Targets cover only the whole workspace. Results follow the current owner of a record. The Sales page still uses UTC months.

The migration has been applied to `crm_test` but not to the development database. Run `pnpm db:migrate` before opening Home there.

Not verified: Safari, Firefox, screen readers, and several people using the dashboard at once on a large workspace.

## Demo workspace seeder

`pnpm db:seed:demo` adds an optional Brightwave Software workspace to the local development database so the interface can be reviewed with realistic records. It has no migration. See [Development](DEVELOPMENT.md#demo-workspace).

Type checking, lint, 31 API unit/HTTP tests and all 186 database integration tests passed, including four for the seeder. Sixteen desktop and three mobile screens loaded as a demo Admin with no page or request errors. The committed browser suites and the production build were not run for this change.

## App shell redesign, part 2: navigation, search and Home

Built on `feat/app-shell`, not merged. The sidebar groups destinations by task, and workspace administration moved into Settings. Phones have a bottom shortcut bar. Search finds pages and records and can start a new record. **New** opens the existing record forms from any page. Home shows due tasks, deals that need attention, today's meetings, sales against target, and setup progress. `GET /organizations/{organizationId}/today` supplies the first three, and task lists can be sorted by due date. There is no database migration. See [Design system](DESIGN_SYSTEM.md) and [Architecture](ARCHITECTURE.md).

A review then fixed five problems, each with a regression test that failed first:

- A record form opened from **New** lost its text when one background access check failed. It now survives a temporary failure and closes when access is refused or the workspace changes. Failed access checks still hide pages and navigation ([Authorization](AUTHORIZATION.md)).
- Home dropped its content and any open deal edit when a background refresh failed. It now keeps the last data and says it could not be refreshed. A temporary failure to refresh the workspace list no longer replaces the open page, on any workspace page.
- Workflow pickers showed "Current selection" instead of the chosen name, and "Invalid UUID" when empty.
- The workspace menu closed by itself if it was opened while a page was loading.
- Confirmation messages covered the bottom shortcut bar on phones and tablets.

On 2026-12-12 these passed against local PostgreSQL, Redis and Mailpit: `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (31 API and 58 web), `pnpm test:integration` (182), `pnpm build`, and `pnpm test:e2e` (174 desktop and mobile cases). `pnpm test:e2e:preview` passed 173 of 174. The other case, an appearance save during an account switch on mobile, stalled while loading and then passed 40 of 40 repeats. The stall comes from older code: `AuthSynchronization` clears queries the page has just started when the session first resolves. It is not fixed.

Earlier, in Chromium with generated API responses, 20 routes at desktop and phone widths and the shell flows (search, quick create, completing and undoing a task, fixing a deal, setup, workspace menu, dark theme, signed out, limited role, unavailable workspace) had no script errors, page overflow or axe WCAG A/AA violations.

Fixed from the review: late search results no longer change what Enter opens. Matching pages are listed first, records and the actions below them appear together once the search finishes, and a refresh keeps the highlighted result. Three new tests in `command-palette.spec.tsx` failed before the fix. All 61 web unit tests, web type checking, and lint and formatting of the changed files passed; the browser suites were not rerun.

Open from the review: Home uses the workspace day for deal signals while deal risk and recommendations use UTC; Home lists at most ten meetings without saying there are more; the sidebar task count loads the whole Today response; and the calendar's **Today** button uses the browser's day in UTC fields.

Not verified: Safari, Firefox and screen readers.

## App shell redesign, part 1: shared components

On `feat/app-shell`, not merged. Every select, text area, checkbox, date field, table, status label and person row in the web app now comes from `@crm/ui`, and ESLint rejects hand-built versions. The package gained Field and its `*Field` variants, Select, Combobox, DatePicker, Checkbox, Popover, Table, Tabs, Badge, Avatar and Person. `react-day-picker` was added for the calendar, which loads on demand. The company, contact, lead and member pickers and the time zone lists share one searchable dropdown. See [Design system](DESIGN_SYSTEM.md).

Formatting, lint, type checking, production builds and 28 web unit tests passed. Twenty routes were rendered at desktop and phone widths in Chromium with generated API responses, along with the main forms: no page overflow, script errors or axe WCAG A/AA violations. The API did not change.

The integration and Playwright suites first ran with part 2, above, including the five browser specs updated for the new pickers (`crm`, `deals`, `settings`, `integrations-reporting`, `ai-email`).

Safari and Firefox were not checked; select lists fall back to the native menu there.

## Milestone 4.11

Compatible AI apps can discover and call workspace-scoped CRM search and reporting tools over MCP. Workspace owners approve and revoke OAuth identities under Settings. The CRM assistant also provides a read-only support ticket search through one configured, workspace-approved endpoint. The API checks the current CRM grants and audits tool activity. [MCP integrations](MCP_INTEGRATIONS.md)

Prisma validation, lint, formatting, type checking, production builds, 45 unit and HTTP tests, and all 177 integration tests passed. The additive migration applied to the dedicated test database. All eight MCP routes appeared in local OpenAPI. Focused and full browser suites passed in development and production preview across desktop and mobile. The full development suite passed all 168 cases on their first attempt. The preview suite had 167 first-attempt passes and one mobile design-system contrast check that passed on retry and again in isolation.

OAuth introspection and MCP client and server exchanges were verified using local test fixtures. Live validation remains open for a configured OAuth provider and support endpoint.

## Milestone 4.10

The CRM assistant can plan and run up to three read-only lookups in one workspace request. It uses the Directory and Reports permission checks and shows links and report tables from the actual query results. The planner receives the question and the available kinds. [CRM assistant](CRM_ASSISTANT.md)

Prisma validation, type checking, lint, formatting, production builds, 45 unit and HTTP tests, and 173 integration tests passed. Integration coverage exercised workspace isolation, combined record and report evidence, result bounds, invalid and unauthorized plans, metering, and permission changes during planning. The provider was verified with HTTP fixtures. The isolated database already had all 25 migrations.

All 164 desktop and mobile browser regression cases passed. Eight focused development and eight production-preview browser cases also passed, covering a rejected request, compound lookup results, keyboard access, narrow layouts, and opening a matched record. The assistant route, API proxy, both OpenAPI operations, and environment configuration passed smoke checks.

## Milestone 4.9

Workflows can translate a plain-language request into an editable rule for lead and deal events. Drafts support conditions, delays, follow-up tasks, and lead self-assignment, and start with run approval selected. The API validates current workflow and CRM grants, and the existing builder handles explicit saving and activation. [Intelligent workflow automation](INTELLIGENT_WORKFLOW_AUTOMATION.md)

Prisma validation, type checking, lint, formatting, production builds, 45 unit and HTTP tests, and 168 integration tests passed. Integration cases covered opt-in, scoped activation options, model validation, self-assignment, usage limits, and a grant changing during generation. The provider was verified with HTTP fixtures. The isolated database already had all 25 migrations. The first integration run encountered a session-expiry test timeout during machine sleep. The isolated test and the full suite passed after wake.

All 162 desktop and mobile browser regression cases passed. Four focused development and four production-preview browser cases also passed, covering keyboard and narrow-width review, editing, saving a paused rule, explicit activation, and approval before the runner created the task. The workflow draft route, API proxy, both OpenAPI operations, and environment configuration passed smoke checks.

## Milestone 4.8

Open deals show a risk level based on overdue close dates and tasks, stale records, and missing deal information. The panel shows the contributing factors and refreshes after CRM changes. Enabled workspaces can ask AI to prioritize the current factors. The provider receives evidence codes, and the CRM validates the ordering against current records and permissions. [Deal risk analysis](DEAL_RISK_ANALYSIS.md)

Prisma validation, type checking, lint, formatting, production builds, 45 unit and HTTP tests, and 163 integration tests passed. Integration coverage included workspace isolation, pipeline and activity grants, deterministic levels, provider output validation, usage limits, and task changes during prioritization. The provider was verified with HTTP fixtures, and the isolated database already had all 25 migrations.

All 160 desktop and mobile browser regression cases passed. Eight focused development and eight production-preview browser cases also passed, covering keyboard access, narrow layouts, AI factor ordering, task completion, denied reads and recovery, and closing a deal. The Deals route, same-origin proxy, both risk OpenAPI operations, and risk environment configuration passed smoke checks.

## Milestone 4.7

Reports can interpret a plain-language request as an editable report draft with a live result. The provider chooses a readable dataset and one of the existing periods. The CRM calculates the numbers, and the user can review the preview and save the draft through the existing report workflow. [AI-generated reports](AI_GENERATED_REPORTS.md)

Prisma validation, type checking, lint, formatting, production builds, 45 unit and HTTP tests, and 158 integration tests passed. Integration checks covered real workspace aggregates, source grants, provider inputs and output validation, and generation limits. The provider was verified with HTTP fixtures. The isolated database already had all 25 migrations.

All 158 desktop and mobile browser regression cases passed. Six focused development and six production-preview browser cases also passed, covering report review, keyboard access, narrow layouts, editing a generated range, explicitly saving and pinning a draft, and downloading the real counts as CSV. The Reports route, same-origin proxy, both AI report OpenAPI operations, and report environment configuration passed smoke checks.

## Milestone 4.6

In enabled workspaces, Directory accepts natural-language questions and shows the interpreted filters alongside matches from the live CRM. Search supports readable leads, contacts, companies, and deals, with filters for keywords, ownership, status, and expected close dates. It shares the existing directory permission checks and record links. The provider interprets the phrase, and the CRM searches its own database. [Natural language CRM search](NATURAL_LANGUAGE_CRM_SEARCH.md)

Prisma validation, type checking, lint, formatting, production builds, 45 unit and HTTP tests, and 154 integration tests passed. Search integration cases exercised scoped records, literal keywords, filter combinations, provider request contents, usage limits, and permissions revoked while the provider was running. The provider was verified with HTTP fixtures. The isolated database already had all 25 migrations.

All 156 desktop and mobile browser regression cases passed. Six focused development and six production-preview browser cases also passed for Directory and natural-language search. The new search flow covered unsupported and empty searches, interpreted filters, keyboard access and narrow layouts, keyword mode, and opening a matching contact. The Directory route, same-origin proxy, both search OpenAPI operations, and search environment configuration passed smoke checks.

## Milestone 4.5

The Sales dashboard offers ranked follow-ups for open deals, grounded in visible facts such as overdue close dates, missing amounts, and overdue tasks. Members can open the deal or edit and save a follow-up task. The provider receives temporary references and signal codes. Generation is restricted to approved workspaces and uses a separate workspace budget. [AI sales recommendations](AI_SALES_RECOMMENDATIONS.md)

Prisma validation, type checking, lint, production builds, 45 unit and HTTP tests, and 148 integration tests passed. The integration checks verified candidate privacy, workspace and activity grants, model response validation, usage limits, and a deal closing during generation. The provider request was verified with HTTP fixtures. The existing 25 migrations required no changes.

All 154 desktop and mobile browser regression cases passed. Eight focused development and eight production-preview browser cases also passed, covering filter changes, narrow layouts, the deal link, and an edited follow-up saved to the real timeline. The Sales route, API proxy, and both recommendation OpenAPI operations passed smoke checks.

## Milestone 4.4

Completed Calendar meetings can receive a recap from an uploaded MP3 or WAV clip or a pasted transcript. The user can review the transcript and edit the generated recap before saving. The approved text is attached to its meeting. Meeting revision checks and separate workspace limits govern transcription and generation. [AI meeting intelligence](AI_MEETING_INTELLIGENCE.md)

Prisma validation, type checking, lint, production builds, 45 unit and HTTP tests, and 144 integration tests passed. Integration coverage includes bounded audio uploads, CSRF, workspace and role isolation, stale meeting revisions, usage limits, and idempotent approval. The OpenAI adapters were verified against HTTP fixtures.

The local migration preserved existing meetings, contacts, mail, and scores. A repeat applied zero changes, and a fresh database applied all 25 migrations. Development startup, the API proxy, and the four recap OpenAPI operations passed smoke checks. Eight focused browser cases and ten production-preview cases passed, including desktop and mobile transcript review and approved recap retrieval. All 152 browser regression cases passed. The final dialog correction passed two focused development cases and two preview cases, including the return to the transcript and the input warning check.

## Milestone 4.3

Users can generate an editable recap, key points, and action items from pasted conversation text on a lead, contact, company, or deal timeline. Generation requires workspace opt-in and parent-record permissions. Approved drafts become notes, and retries reuse the saved activity. Model requests use the shared structured-output adapter and a separate workspace summary budget. [AI conversation summaries](AI_CONVERSATION_SUMMARIES.md)

Prisma validation, type checking, lint, production builds, 45 unit and HTTP tests, and 141 integration tests passed. Integration cases exercised permissions, separate workspace configuration, provider input, response validation, rate limits, stale record handling, and concurrent or repeated approvals. Six focused desktop and mobile browser checks passed, including editing and saving a summary at narrow widths. The provider request was verified against an HTTP fixture. Development startup and all three conversation summary OpenAPI operations passed smoke checks. All 150 desktop and mobile browser cases passed in development, and eight focused production-preview cases passed across conversation summaries, activities, and the email assistant.

## Milestone 4.2

The email assistant generates introductions, follow-ups, and meeting requests in enabled workspaces. It submits the operator's brief, purpose, and tone to the model and adds the local contact greeting. The operator reviews and edits the draft before approving delivery. Draft attempts are bounded and audited, and approved mail uses the existing encrypted outbox, quotas, recipient checks, and delivery history. [AI email assistant](AI_EMAIL_ASSISTANT.md)

Prisma validation, type checking, lint, production builds, 45 unit and HTTP tests, and 137 integration tests passed. The integration checks exercised CSRF and workspace eligibility, contact revision conflicts, malformed responses, generation limits, privacy of the provider input, and idempotent approved delivery. The provider was tested against an HTTP fixture.

The local migration preserved existing CRM, template, and mail records. A repeat applied zero changes, and a fresh database applied all 24 migrations and verified the mail scope constraint and workspace foreign keys. Development startup and both new OpenAPI operations passed smoke checks. Six focused browser cases passed, including desktop and mobile review, accessibility checks, and delivery of the edited text through local SMTP. All 148 desktop and mobile browser cases passed in development. Eight focused production-preview cases passed across AI email, Integrations and Reporting, and Billing.

## Milestone 4.1

An open lead can be scored using the workspace's converted and disqualified leads. A local model learns the direction of four profile signals and shows the contributing factors beside a saved score. The lead directory shows saved scores and flags them when the lead revision changes. A bounded training history, permission checks, and transactional writes keep the model and its audit record within the workspace. [AI lead scoring](AI_LEAD_SCORING.md)

Prisma validation, type checking, lint, production builds, 45 unit and HTTP tests, and 133 integration tests passed. Integration tests exercised workspace isolation, read-only roles, CSRF, insufficient history, concurrent score requests, saved explanations, revision conflicts, and deletion of a lead with a score.

The additive migration preserved existing records and added no synthetic scores. A repeat applied zero changes, and a fresh database applied all 23 migrations and verified the compound foreign key and training history index. Development startup, the same-origin proxy, and both scoring OpenAPI operations passed smoke checks. Six focused desktop and mobile cases passed, including score generation at narrow widths and automated accessibility checks. All 146 desktop and mobile browser cases passed in development. Eight focused production-preview cases passed across AI lead scoring, the lead lifecycle, and sales reporting.

## Milestone 3.5

The platform console separates support and administrator accounts from workspace roles. It shows workspace and subscription summaries, queue counts, and recent operator actions. Administrators can suspend or restore workspaces, pause or resume scheduled reports and outgoing webhooks, extend active trials once by seven days, and refresh mapped Stripe subscriptions. Changes enforce an operations revision and record the operator and reason in the workspace audit history. [Platform administration](PLATFORM_ADMINISTRATION.md)

Prisma validation, type checking, lint, formatting, production builds, 43 unit and HTTP tests, and 131 integration tests passed. Integration coverage includes platform role isolation, session and CSRF checks, overlapping trial-extension attempts, data visibility, worker holds, and subscription reconciliation with a Stripe HTTP fixture.

The upgrade preserved existing workspace, billing, CRM, mail, and workflow record counts. A repeat applied zero changes, and a fresh database applied all 22 migrations and verified the operations revision constraint and platform indexes. Development startup, the same-origin proxy, and all five Platform API operations passed smoke checks. The suspension and restore journey passed accessibility and layout checks on desktop and mobile. All 144 desktop and mobile browser cases passed in development. Ten focused production-preview cases passed across Platform administration, Billing, Integrations and Reporting, and Workflows.

## Milestone 3.4

Billing shows Free and Pro plans, a 14-day Pro trial, seat and resource usage, subscription state, and recent invoices. Owners can access configurable Stripe Checkout and the customer portal. Signed events reconcile current workspace subscriptions. Invitation, report, workflow, and contact-email writes check current quotas. Report and webhook jobs check Pro access before execution or delivery. [Billing](BILLING.md)

Prisma validation, type checking, lint, production builds, all 43 unit and HTTP tests, and all 125 integration tests passed. The billing tests exercised Stripe HTTP requests against a local fixture, verified raw event signatures and replay handling, and checked concurrent checkout and seat reservations. The Billing page passed focused desktop and mobile browser checks with payments disabled. Stripe sandbox and live account validation remain open.

The additive migration preserved local CRM, mail, and workflow record counts and added billing records to every existing workspace. A fresh database applied all 21 migrations and verified the payment event foreign key. Development startup and all six Billing OpenAPI operations passed smoke checks. All 142 desktop and mobile browser cases passed in development, and eight Billing, Integrations and Reporting, and Workflows cases passed against the production build. All three billing integration cases passed again with sandbox settings present and isolated from the provider.

## Milestone 3.3

Reports builds saved views from lead sources, conversion, team deal outcomes, or activity. Users can pin reports to a dashboard, schedule daily or weekly snapshots, and export live data or the latest snapshot as CSV. Integrations sends contact email through the configured SMTP connection, exports meetings as iCalendar files, and shows signed workflow webhook deliveries. [Integrations and reporting](INTEGRATIONS_REPORTING.md)

Prisma validation, type checking, lint, production builds, all 43 unit and HTTP tests, and all 122 integration tests passed. Integration cases covered dataset authorization, scheduled snapshots, spreadsheet-safe CSV, scoped mail queuing, calendar export, and HMAC signatures across a retried webhook delivery. Four focused browser cases passed in development on desktop and mobile, including SMTP delivery via Mailpit.

The additive local migration preserved CRM, mail, and workflow record counts. A repeat applied zero changes, and a fresh database applied all 20 migrations and verified the compound webhook run foreign key. Development startup and all 17 new OpenAPI operations passed smoke checks. All 140 desktop and mobile browser cases passed in development. Eight production-preview cases passed across Integrations and Reporting, Workflows, and Authentication.

## Milestone 3.2

The Workflows builder configures lead creation, lead status, and deal-stage triggers, plus one-time scheduled lead runs. Rules can filter status, add a delay and approval step, assign leads, and create follow-up tasks. CRM changes queue work transactionally. The PostgreSQL runner rechecks delegated grants and applies each run's changes and audit events together. Run history shows status and failures with approval and retry controls. [Workflow automation](WORKFLOW_AUTOMATION.md)

Prisma validation, type checking, lint, production builds, all 43 unit and HTTP tests, and all 118 integration tests passed. The integration suite confirmed that a forced action failure rolls back the earlier assignment, exhausts the automatic retries, and succeeds exactly once after a manual retry. The builder, approval, and resulting task passed focused desktop and mobile browser checks.

The additive local migration preserved CRM record counts and verified workflow grants across all five default role types. A fresh database applied all 19 migrations and verified the compound workflow run foreign key. Development startup and all eight Workflow OpenAPI operations passed smoke checks. All 136 desktop and mobile browser cases passed in development, and ten Workflow, Lead, and Deal cases passed against the production build.

## Milestone 3.1

Sales provides monthly won value, win rate, a stage-weighted forecast, and a pipeline-stage report. Each report uses one currency and a UTC calendar month. New deal outcomes record a close timestamp. Previously closed deals and imported closed deals without a recorded close date are counted separately. Owners, Admins, and Managers can set revision-checked monthly targets. [Sales intelligence](SALES_INTELLIGENCE.md)

Schema validation, type checking, lint, formatting, and production builds passed. All 43 unit and HTTP tests and 113 integration tests passed, including currency and workspace boundaries, unknown close dates, and concurrent target writes. All 134 development browser cases passed across desktop and mobile after scoping a Teams search assertion to its results. Six focused Sales and Deals browser cases passed against the production build.

The local migration preserved CRM record counts and backfilled sales grants for all five role types. A repeat applied zero changes. A fresh database applied all 18 migrations and verified the target foreign key. Development startup, the web proxy, and both Sales OpenAPI operations passed smoke checks.

## Milestone 2.5

The unified Directory supports cross-record search, paged sortable tables, owner and tag filters, typed custom fields, and personal saved views. Records show custom values on their detail screens. Bulk tagging and assignment use revision-checked workspace transactions. CSV import previews row errors and revalidates before committing. Filtered exports protect spreadsheet cells and omit unreadable relationship IDs. Exact duplicate matches can be merged while preserving activities, files, and CRM relationships. [Directory extensions](DIRECTORY_EXTENSIONS.md)

The additive local migration preserved record counts and backfilled all five default role mappings. A repeat applied zero changes. A fresh database applied all 17 migrations and verified the scoped saved-view membership link. Local startup passed checks for all 16 Directory OpenAPI operations, including anonymous and missing-CSRF denials.

All 43 unit/HTTP tests, 109 integration tests, and 132 full development browser cases passed. The full browser run identified a repeated React key in the record panels. The custom-field panel, activity timeline, and delete dialog now have distinct keys. After that correction, 20 focused development browser cases and four production-preview cases passed.

## Milestone 2.4

Lead, contact, company, and deal details have searchable, paged activity timelines. Users can add and edit notes and tasks, tag records, and upload or download supported attachments. My Tasks shows the current member's assigned work by status. The workspace feed repeats the parent-record permission for every row and download. Activity changes use revision checks and audit entries with generic labels. [Activities](ACTIVITIES.md)

The additive local migration preserved CRM record counts and backfilled the five default role mappings. A repeat applied zero migrations. A fresh disposable database applied all 16 migrations and verified the one-parent activity constraint. Local startup exposed all six Activities OpenAPI operations with the expected authentication and CSRF responses.

Lint, type checking, Prisma validation, and production builds passed. All 43 unit/HTTP tests, 104 database integration tests, 128 full development browser cases, and 20 focused production-preview cases passed. The browser checks covered Viewer access, editing notes, removing tags, task completion and reopening, exact download bytes, keyboard focus, and both themes at 320 pixels.

## Milestone 2.3

Deals have workspace owners, optional contact and company relationships, decimal values with a currency, and expected close dates. The Kanban board shows live stage counts, search and ownership filters, per-column pages, desktop dragging and keyboard and touch movement. Pipeline management supports custom names, order, outcomes and probabilities. Moving a deal and editing a pipeline use revision checks and closed audit events. [Deals and pipelines](DEALS_PIPELINES.md)

The additive local migration preserved lead, contact, and company record counts. A repeat applied zero migrations. All five role mappings and starter Sales stages were verified. All 15 migrations applied to a new disposable database. Startup, readiness, the same-origin proxy, and 11 OpenAPI operations passed local smoke checks.

Lint, type checking, Prisma validation and production builds passed. All 43 unit/HTTP tests and 99 database integration tests passed. The full development browser suite passed 124 cases, including contact and company selection in the deal form. The 16 focused production-preview cases covered desktop and mobile workflows, including movement, role-aware controls and contained horizontal scrolling.

## Milestone 2.2

Leads have a searchable directory, status and owner filters, and revision-checked editing. Qualified leads convert once into a contact, with optional creation of or linkage to a company. The resulting contact and any new company inherit the lead's owner. Leads, contacts, and companies now support workspace-member assignment. Member removal clears affected assignments and increments revisions. [Leads and ownership guide](LEADS.md)

The development database applied the additive migration while preserving contact and company row counts. A repeat applied zero migrations. All five role backfills matched the default grants. A fresh disposable database applied all 14 migrations. Local startup and the API proxy passed checks for nine new OpenAPI operations, including the authentication and CSRF denials.

Lint, type checking, Prisma validation and the production build passed. All 43 unit/HTTP and 94 database integration cases passed. The full development browser suite passed 120 cases. All 12 focused production-preview cases also passed in desktop and mobile Chromium, covering owner assignment, filters, conversion, Viewer controls, keyboard focus, and the 320-pixel light and dark form.

## Milestone 2.1

The CRM has workspace-scoped contact and company directories with search, pagination, detail screens and real create/edit/delete actions. Contacts can link to a company in the same workspace. Company detail opens the filtered contact directory. The release adds eight grants, including read-only access for Viewers and delete access for Owners and Admins. Revision checks protect edits and deletes, and audit entries record generic resource labels. [CRM directory guide](CRM_DIRECTORY.md)

The local upgrade applied migration `202612010001_crm_contacts_companies`. A second run had no pending migrations. The grant backfill matched all five default role types in the local workspace. A fresh disposable database applied all 13 migrations.

All 90 database integration cases passed, including six covering CRM data isolation, concurrent revisions, partial updates, linked-company deletion, grant checks and audit privacy. Development startup and the same-origin API proxy passed. The smoke test verified all 10 CRM OpenAPI operations and expected anonymous and missing-CSRF denials.

Lint, type checking, Prisma validation and production builds passed. The complete development browser suite passed **116 cases**. After the final CRM read-cache change, **43 unit/HTTP cases**, **22 focused production-preview cases** and **8 focused development browser cases** passed. Browser checks covered desktop and mobile, role-aware controls, stale edits, keyboard focus and 320-pixel light and dark layouts.

## Verification for milestones 1.6 and 1.7

[Phase 1 release validation](RELEASE_VALIDATION.md) records the local check results, the exact hosted CI baseline, and the remaining production checks.

- Frozen installation, lint, formatting, type checks, Prisma validation and production builds passed.
- The published baseline passed **112 browser cases in each of development and production preview**. Checks exercised desktop and mobile Chromium, keyboard navigation, both themes, and narrow and tablet layouts.
- All **12 migrations** applied on a fresh database. The existing local database was current, and redeploying the migrations applied zero changes.
- The final dependency update cleared the two registry advisories. **41 unit/HTTP** and **84 real database integration** cases passed again. Patched build outputs matched the baseline byte for byte, and all **26 focused production preview cases** passed on the patched workspace.
- Development smoke verified readiness, the sign-in page, the same-origin API proxy, and all **13 Settings and Audit OpenAPI operations**. Six anonymous reads returned 401 and seven requests without CSRF proof returned 403.

## Review and handoff

[Settings and audit](SETTINGS_AUDIT.md), [review](SETTINGS_AUDIT_REVIEW.md), [ADR 0006](adr/0006-settings-audit.md) and [1.6 summary](../.planning/plans/01-06-SUMMARY.md) document revisions/defaults, actual optional alerts, audit coverage/privacy and home semantics. Existing [Authentication](AUTHENTICATION.md), [Tenancy](TENANCY.md) and [Authorization](AUTHORIZATION.md) remain authoritative for their boundaries.

Implementation commits: plans/ADR `4efd4f8`; settings/revisions `0ef6313`; notifications/home API `3095a2c`; atomic audit events `74c0cff`; scoped readers/home activity `085c917`; interfaces/browser regressions `b7a0447`. Home review `489b736` and narrow-header/save-acknowledgement review `f61dfb8`; Final local acceptance is recorded in the release validation report.

Review corrections include runtime scope XOR, useful audit filter feedback, failed-reload draft preservation, account-bound late acknowledgements, same-scope General draft retention and grant-keyed home queries. No unresolved critical/high finding was identified in this focused review; production release acceptance remains separate.

## Remaining scope and limits

- Custom roles, verified email changes, avatar uploads and additional notification channels remain open.
- API authorization is immediate; other accounts' views refresh grants on focus/next passive sixty-second check. SMTP preflight cannot recall already accepted email; acceptance independently rechecks authority.
- Retention/archive, privileged audit storage controls, RLS, queue monitoring/cleanup, backup/restore and measured large-data search scaling require separate strategies.
- Production TLS/proxy/cookies/SMTP, deployed security, manual native screen-reader and zoom validation remain unverified.
- Direct mailbox and calendar synchronization, per-seat and metered invoicing, and later product phases remain open.

## Continuation

1. Use Node 24, then `pnpm env:setup`, `pnpm infra:up`, `pnpm db:generate`, `pnpm db:migrate` and `pnpm dev`.
2. Register and verify through Mailpit or sign in to an existing local account. Open Settings → Billing to review the workspace trial and quotas.
3. Review the [remaining production checks](RELEASE_VALIDATION.md#production-checks-still-to-schedule).
4. Further Phase 4 scope follows the [roadmap](ROADMAP.md) and requires explicit authorization.

## Git publication — 2026-12-01

The user authorized publishing this CRM project to `git@github.com:Nitish27/crm-platform.git`. The repository was empty when inspected. The `feat/settings-audit` branch was the first published implementation. GitHub also has `feat/crm-activities` at `32bd455`. All commits use repository-local `Nitish27 <Nthakur1990@gmail.com>` identity. Environment files, generated clients, dependencies and test/build artifacts remain ignored.

Publication checks passed: lint, typecheck, **41 unit/HTTP tests** (23 API, 18 web), build, formatting, whitespace and relative documentation links. Credential-pattern scans found no matches in the publishable files or 607 historical file versions. The full milestone acceptance ran afterward and is recorded in the release validation report.

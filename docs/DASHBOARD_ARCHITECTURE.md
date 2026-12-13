# Dashboard architecture

How Home (`/workspace`) is built. See [Metric definitions](METRIC_DEFINITIONS.md) for what each number means and [Dashboard design](DASHBOARD_DESIGN.md) for layout and interaction decisions.

## Data flow

```mermaid
flowchart LR
  URL[Address: view, period, filters] --> Page[DashboardPage]
  Pref[(DashboardPreference)] --> Page
  Page --> Widgets
  Widgets -->|shared query options| Cache[TanStack Query]
  Cache --> API[DashboardController]
  API --> Scope[Actor and scope: grants, time zone, currency, filters]
  Scope --> SQL[Scoped aggregate queries] --> DB[(PostgreSQL)]
```

The address holds the view, period, comparison, currency, pipeline, team and owner, so a filtered dashboard can be reloaded, bookmarked and shared. A link never grants access: the person who opens it sees only what their own role allows.

The saved layout loads first because it decides which widgets, and so which requests, are needed. Each widget then loads, fails and retries on its own.

## Code

| Where                                                 | What                                                                                           |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `packages/contracts/src/dashboard.ts`                 | Request and response schemas, periods, widget, view and metric names, limits                   |
| `apps/api/src/dashboard/dashboard-period.ts`          | Turns a named period into calendar days, and finds the comparison and forecast periods         |
| `apps/api/src/dashboard/dashboard-scope.ts`           | The shared `FROM … WHERE` for deals, leads and tasks, with tenant, grant and filter predicates |
| `apps/api/src/dashboard/dashboard-*.ts`               | One file for each widget’s aggregates                                                          |
| `apps/web/src/features/dashboard/dashboard-layout.ts` | The widget and view registry: titles, required grants, sizes and default layouts               |
| `apps/web/src/features/dashboard/dashboard-kpis.ts`   | The metric registry: label, definition, which direction is good, how to read the value         |
| `apps/web/src/features/dashboard/insights.ts`         | The fixed rules behind **What stands out**                                                     |
| `apps/web/src/features/dashboard/widget.tsx`          | The widget frame with its loading, error and stale-data states                                 |
| `packages/ui/src/components/chart`                    | `TimeChart` and `Sparkline`, drawn as SVG without a chart package                              |

## API

All paths start with `/api/v1/organizations/:organizationId/dashboard`.

| Method and path    | Returns                                                                        | Permissions                                                                 |
| ------------------ | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `GET /options`     | Today, time zone, currencies, and the pipelines, teams and people to filter by | `organization.read`; each list needs its own read permission                |
| `GET /summary`     | Deal, lead and task totals, the comparison, and daily values                   | `organization.read`; each section is `null` without its permission          |
| `GET /pipeline`    | Open deals by stage                                                            | Sales totals                                                                |
| `GET /forecast`    | Won and expected deals for the current month or quarter                        | Sales totals                                                                |
| `GET /leads`       | The lead funnel and sources                                                    | `leads.read`; won figures also need sales totals                            |
| `GET /team`        | Results for each member                                                        | `members.read` and sales totals; lead and task columns need their own       |
| `GET /attention`   | Open deals with a reason to act, 8 by default and at most 25                   | `deals.read`, `pipelines.read`                                              |
| `GET /records`     | The deals or leads behind a number, 25 at a time                               | Sales totals for deals, `leads.read` for leads, both for lead-to-deal steps |
| `GET /preferences` | This member’s saved layout and its revision                                    | `organization.read`                                                         |
| `PUT /preferences` | The saved layout                                                               | `organization.read`                                                         |

“Sales totals” means `sales.read`, `deals.read` and `pipelines.read` together.

Every read accepts `currency`, `pipelineId`, `teamId` and `owner` (`mine`, `unassigned` or a membership ID), except options and preferences. Summary, leads, team and records also accept `range`, `compare`, and `from` and `to` for a custom range. Unknown parameters, impossible dates and ranges over 366 days return 400.

Lead and task totals have no currency or pipeline, so those two filters do not change them.

For example, won deals for one owner last quarter against the year before:

```text
GET /summary?range=last_quarter&compare=year&owner=mine&currency=USD
```

Responses follow the schemas in `packages/contracts`, which the API documents in OpenAPI and the browser validates. Money is a decimal string with two places.

## Security

- Requests pass `SessionGuard`, `TenantGuard` and `PermissionGuard`. The service then reads the member’s current role again and refuses a request whose grants are gone.
- Each aggregate repeats the membership, the workspace’s suspension state and the required grants inside the SQL (`granted`). A grant removed during a request yields nothing.
- Every query starts from `organizationId`, and joins between deals and stages include it. A pipeline, team or owner ID from another workspace matches no records.
- Choosing a team narrows the result. It never adds access, and it needs `teams.read`.
- Saving a layout uses the existing origin and CSRF checks, then locks the account and workspace and checks the session again. The layout may only name known widgets, sizes and metrics.
- Reads are passive, so refreshing Home does not keep an idle session alive.
- The browser hides widgets the role cannot use. This is presentation only; the API decides.

A layout change is a personal display choice and writes no audit event.

## Consistency

Each aggregate endpoint reads inside one `REPEATABLE READ` transaction, so the totals, daily values and comparison in a response always agree. Two endpoints can still differ by a change made between them. The list behind a number reuses the same query fragments as its total, so it finds the same records.

Dashboard queries sit under the CRM cache key. Saving a record, finishing a task or pressing **Refresh** therefore updates every number that depends on it. Data is reused for one minute, and a failed refresh keeps the last numbers and says so.

## Saved layouts

`DashboardPreference` holds one row for each membership: the settings as JSON and a revision. It is deleted with the membership.

A save sends the revision the changes started from. If another tab saved first, the API returns 409 and the open draft is kept. Only layouts that differ from the default are stored, so an untouched view picks up later improvements. If a stored layout no longer matches the schema, the default is used.

## Performance

Totals are computed on request from existing indexes; there is no cache or summary table to fall out of date. Just-in-time compilation is turned off inside dashboard transactions because compiling took longer than running these queries.

On a local synthetic workspace with 100,000 deals and 100,000 leads, Overview finished all requests in about 1.0 second for “This year” against the year before, and Team in about 0.7 seconds for the last 90 days. These are single-user measurements on one laptop, not a load test.

A workspace much larger than that would be the reason to add daily summary tables. The contracts would not need to change.

## Add a metric

1. Add its name to `DASHBOARD_KPIS` in the contracts and, if the data is new, a field to the summary schema.
2. Compute it in the matching `dashboard-*.ts` file, starting from `dealsFrom`, `leadsFrom` or `tasksFrom` so it is scoped.
3. Describe and read it in `dashboard-kpis.ts`, and give its grants in `dashboard-layout.ts`.
4. Add an integration test with known records, and a row in [Metric definitions](METRIC_DEFINITIONS.md).

TypeScript reports every registry that is missing the new name.

## Add a widget

1. Add its name to `DASHBOARD_WIDGETS` in the contracts.
2. Add its title, grants and allowed sizes to `widgets` in `dashboard-layout.ts`, and place it in a default layout if it belongs in one.
3. Build it with `Widget` and `WidgetData`, and register it in `components` in `dashboard-page.tsx`.

Read data through the shared query options in `dashboard-api.ts`. Widgets that ask for the same data then share one request.

## Decisions

| Decision                                       | Reason                                                                                      | Trade-off                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Scoped SQL for aggregates                      | Daily grouping by time zone and funnel steps cannot be expressed in Prisma’s query builder  | Tenant and grant predicates are explicit, so they live in one file |
| One endpoint for each widget’s data            | Widgets load and fail separately, and a role only requests what it can read                 | Several small requests instead of one                              |
| Filters in the address, layout in the database | A view can be shared while a layout stays personal and follows the member to another device | Filters are not remembered, apart from the chosen default period   |
| Charts drawn in `packages/ui`                  | Three simple forms, themed by tokens, with keyboard and table access and no new dependency  | New chart types must be written                                    |
| No summary tables or cache                     | Numbers match the records at once, and current volumes are fast enough                      | Cost grows with the number of records in the period                |

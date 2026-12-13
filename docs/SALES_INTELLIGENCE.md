# Sales intelligence

Open **Sales** in an active workspace. Choose a report month and a currency, then select **Apply filters**. The dashboard opens on the current UTC month in USD. Each report uses one currency.

| Measure              | Calculation                                                                                                                                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Won value            | Sum of recorded amounts for currently won deals with a close date in the report month.                                                                     |
| Weighted forecast    | Sum of open deal amounts due in the report month multiplied by their current stage probabilities. Stage and workspace totals round independently to cents. |
| Win rate             | Won count divided by won plus lost count for deals with a close date in the month. A dash indicates an empty sample.                                       |
| Monthly sales target | Workspace won-value goal for the selected month and currency. Progress uses the recorded won value.                                                        |
| Pipeline report      | The same open and closed deal populations grouped by current stage. Choose a pipeline to narrow the stage table.                                           |

[Home](METRIC_DEFINITIONS.md) also shows won value and a forecast, for any period and in the workspace time zone, so totals near a month boundary can differ from this page.

Report periods use the first day of the UTC month through the day before the next month. The dashboard flags deals with missing dates or amounts. Missing amounts contribute zero to monetary totals while the underlying deals still count.

Reports reflect the current deal records. Editing amounts or stage probabilities changes totals. Moving a deal into a different closed outcome records a new close timestamp, and reopening clears it. Moving between stages of the same outcome preserves the date. Older closed deals and CSV imports that lack a recorded outcome date stay out of monthly closed counts. The dashboard counts these records separately.

## Sales targets

Owners, Admins, and Managers can select **Set target** or **Edit target** and enter a positive amount. Every workspace can have one target for each month and currency. On an edit conflict, the dashboard reloads the latest report while keeping the draft in the open dialog. Close and reopen the editor to use the current revision.

## API

Both endpoints use `/api/v1/organizations/:organizationId/sales`.

| Method and path | Input                                                                                          | Required permissions                         |
| --------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `GET /report`   | `month` (YYYY-MM) and `currency` query parameters                                              | `sales.read`, `deals.read`, `pipelines.read` |
| `PUT /target`   | JSON with `month`, `currency`, decimal string `amount`, and `revision` (null for a new target) | Report grants and `sales.targets.manage`     |

Target writes use exact-origin and session-bound CSRF checks and return HTTP 409 when the revision has changed. Changes produce a workspace audit event in the same transaction. Reports use a consistent database snapshot scoped to the authenticated member's workspace and grants.

# Dashboard design

Why Home (`/workspace`) looks and behaves the way it does. See [Metric definitions](METRIC_DEFINITIONS.md) for the numbers and [Dashboard architecture](DASHBOARD_ARCHITECTURE.md) for the code.

![Sales overview of the demo workspace](screenshots/workspace-home.png)

## What Home is for

Home answers three questions, in this order:

1. How are we doing, and is that better or worse than before?
2. What needs action today?
3. Where do results come from, and where do they stall?

Before this redesign, Home answered only the second one. It showed due tasks, five deals that needed attention, meetings, one month of sales against target, and recent activity. It had no period, comparison, filters, pipeline, lead results or team results, and it could not be arranged.

## Views

Each view is a tab with its own address. A member sees only the views their role can use.

| View      | Heading          | Who can open it                                   | Opens first for      |
| --------- | ---------------- | ------------------------------------------------- | -------------------- |
| Overview  | Sales overview   | Everyone                                          | Owner, Admin, Viewer |
| Team      | Team performance | Roles that read members and sales totals          | Manager              |
| My work   | My work          | Everyone; always limited to the member’s own work | Member               |
| Workspace | Workspace        | Roles that can invite people                      | Nobody               |

Roles are starting points, not limits. Any available view can be opened, and a member can choose which one opens first.

## Overview layout

The page uses a grid of 12 columns, in this order:

| Row | Widgets                                  | Columns |
| --- | ---------------------------------------- | ------- |
| 1   | Key numbers: up to six, in one panel     | 12      |
| 2   | Won deals over time, Forecast            | 8 + 4   |
| 3   | Deals that need attention, My priorities | 8 + 4   |
| 4   | Open pipeline, Lead to won deal          | 6 + 6   |
| 5   | Lead sources, What stands out            | 8 + 4   |

Results come first, then action, then explanation. A widget adapts to its own width, not the screen’s, so a chart set to one half behaves like one on a smaller screen.

- **Desktop.** Full grid from 940 px of page width. Between 680 and 940 px, half-width widgets share a row and all others take a full row.
- **Phone.** One column. Table columns that do not fit are folded into the row, so the page never scrolls sideways.

## Interaction

- **Every total that counts deals or leads opens its records** in a panel on the right, without leaving the page. The list has the same total as the number.
- **Each reason for attention has the action that fixes it** in the same row: update the date, set the value, add a task or assign an owner. The fix opens the record’s normal form.
- **Definitions are one click away.** The **i** opens on click, so it works by touch and keyboard.
- **Filters live in one popover** and appear as removable labels under the tabs, so an active filter is never hidden.
- **Refreshing keeps the page steady.** Old numbers stay visible while new ones load. If a refresh fails, the widget says that it shows the last loaded numbers.
- **Customize** opens a panel to add, remove, resize and reorder widgets and key numbers, and to choose the view, period and comparison that open first. Rows can be dragged or moved with arrow buttons. **Restore defaults** returns to the usual layout. Nothing changes until **Save changes**.

A new workspace with no leads or deals shows first steps instead of a page of zeros.

## Visual choices

- One accent color marks the current period. The comparison is gray and the target is a dashed line, so a chart reads without relying on hue.
- Green and red are used only for good and bad news, always with an arrow or words. Neutral changes stay gray.
- Numbers use the largest type on the page, and labels stay small and quiet. Panels have a border and no shadow.
- A chart has one value axis that starts at zero. Two measures with different units never share a chart.
- Bars are used for stages, steps and sources because their lengths can be compared. There are no pie charts, gauges or funnel shapes.
- All controls and charts come from `@crm/ui`. [Design system](DESIGN_SYSTEM.md)

The supplied mockup set the direction: a compact header, a row of key numbers, a large trend beside a narrow summary, and lists below. Its sample figures were not used. Where the CRM has no data for an idea, it was left out.

## Accessibility

The target is WCAG 2.2 AA.

- Charts are one tab stop. Arrow keys move between points and read each value aloud, and **Table** shows the same numbers as a table.
- Reordering works with buttons as well as dragging. Focus stays on the moved row and the new position is announced.
- Panels trap focus and return it to the control that opened them.
- Loading, errors and empty states are text, announced when they appear.
- Motion follows the reduced-motion setting.

Automated checks cover every view in both themes. Screen readers have not been tested by hand.

## What other products do

These observations come from public documentation and product pages read on 13 December 2026. No product was used directly, and some pages are older than the current product. Nothing was copied from their interfaces.

| Product     | Documented behavior                                                                                                                                                                                                                                                                                                                                                                                                                               | What Home does                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| LeadSquared | A [lead source report](https://help.leadsquared.com/how-can-i-track-where-my-leads-have-come-from-using-lead-source-report/) that opens each source, and a [pipeline report](https://www.leadsquared.com/sales-pipeline-report/) by person and source                                                                                                                                                                                             | Shows sources with their outcome, not only their count                                                           |
| Zoho CRM    | [Several kinds of component](https://help.zoho.com/portal/en/kb/crm/analytics-and-dashboards/analytics-dashboards/articles/analytical-components), including funnels, [comparators](https://www.zoho.com/crm/comparator.html) and [target meters](https://www.zoho.com/crm/target-meters.html), up to 20 on a dashboard                                                                                                                           | Gives the same depth with 13 widgets that share one look, and puts the target on the trend instead of in a gauge |
| Pipedrive   | A [conversion report](https://support.pipedrive.com/en/article/insights-reports-deal-conversion) between stages, a [forecast](https://support.pipedrive.com/en/article/insights-revenue-forecast) from value and expected close date, and [goals](https://support.pipedrive.com/en/article/insights-goals)                                                                                                                                        | Forecasts from the same two inputs and names the deals it leaves out                                             |
| HubSpot     | [Dashboard filters](https://knowledge.hubspot.com/dashboards/use-dashboard-filters) applied on top of each report’s own filters                                                                                                                                                                                                                                                                                                                   | Has one set of filters, so two widgets never disagree about what is included                                     |
| Salesforce  | [Dynamic dashboards](https://help.salesforce.com/s/articleView?id=analytics.dashboards_dynamic_lightning.htm&language=en_US&type=5) that show each viewer their own access, and [pipeline coverage](https://help.salesforce.com/s/articleView?language=en_US&id=sales.revenue_insights_forecast_insights.htm&type=5) in the forecast                                                                                                              | Always uses the viewer’s own access, with no setup, and shows coverage                                           |
| Freshworks  | [Team dashboards](https://crmsupport.freshworks.com/support/solutions/articles/50000014430-create-team-dashboards) with live counts, and [backlog reports](https://support.freshdesk.com/support/solutions/articles/50000010308-introducing-new-curated-reports-for-better-insights) by person                                                                                                                                                    | Puts overdue work beside results in the team table                                                               |
| Attio       | [Funnel reports](https://attio.com/help/reference/managing-your-data/dashboard-and-reports/set-up-a-funnel-report) that count every record that ever reached a stage, and separate [historical](https://attio.com/help/reference/managing-your-data/dashboard-and-reports/set-up-a-historical-values-report) and [time in stage](https://attio.com/help/reference/managing-your-data/dashboard-and-reports/set-up-a-time-in-stage-report) reports | Follows one group of leads and says so. Stage history is not stored, so it does not imitate the other two        |
| Linear      | [Insights](https://linear.app/docs/insights) and [dashboards](https://linear.app/changelog/2025-07-24-dashboards) whose segments open the issues behind them                                                                                                                                                                                                                                                                                      | Opens the records behind each number, in place                                                                   |
| Stripe      | A [home page](https://docs.stripe.com/dashboard/basics) with a period, a comparison and a grouping above its charts, and widgets that can be added or removed                                                                                                                                                                                                                                                                                     | Uses the same three controls and keeps the period in the header                                                  |

## Not built

| Idea                                     | What it needs first                                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Time in stage and stage conversion       | A history of each deal’s stage changes                                                                         |
| Change in open pipeline over time        | A daily snapshot of pipeline value                                                                             |
| Targets for a person, team or pipeline   | New target records and rules for who may set them                                                              |
| Cost per lead and return by source       | Cost data                                                                                                      |
| Export or scheduled email of a dashboard | A decision on format and recipients. [Reports](INTEGRATIONS_REPORTING.md) already export and run on a schedule |
| Shared dashboards                        | Ownership and sharing rules. An address can be shared today; a layout cannot                                   |

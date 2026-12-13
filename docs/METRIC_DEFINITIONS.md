# Metric definitions

How Home (`/workspace`) counts each number. The API computes every total from current CRM records; the browser groups, formats and compares the results. The **i** beside a number on the page gives the same definition in one or two sentences.

## Rules for every number

- **Days.** A day is a calendar day in the workspace time zone. Both ends of a period are included. “This” periods end today, so "This month" on 13 December is 1–13 December.
- **Currency.** Every money total uses one currency. Home starts with the currency most deals use and names it in the page header. Amounts in different currencies are never added or converted.
- **Ownership.** Results belong to the current owner of a deal or lead, and the current assignee of a task. Reassigning a record moves its past results too.
- **Missing values.** A deal without an amount still counts as a deal and adds nothing to money totals. The page says how many are missing one.
- **Nothing to measure.** A rate or average with no records behind it shows a dash, not zero. A section the member has no permission for is absent, not zero.

## Periods and comparisons

| Period                     | Days                                            |
| -------------------------- | ----------------------------------------------- |
| Last 7, 30 or 90 days      | That many days, ending today                    |
| This month, quarter, year  | From its first day to today                     |
| Last month or last quarter | The whole calendar month or quarter             |
| Custom range               | The chosen days, at most 366, in past or future |

The default is the last 30 days against the previous period.

| Comparison                 | Days                                                             |
| -------------------------- | ---------------------------------------------------------------- |
| Previous period            | The same number of days, ending the day before the period starts |
| A month or quarter earlier | The same dates 1 or 3 months back                                |
| A year earlier             | The same dates 12 months back                                    |

Dates that do not exist move to the last day of the month: 31 March a month earlier is 28 or 29 February. A period of whole months is compared with whole months, so February is compared with all of January.

Counts and amounts change by a percentage. Rates change by percentage points. An increase from zero shows "Up from zero" because no percentage exists.

## Key numbers

| Number            | Definition                                                                                                                                       | Follows the period | Change |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ | ------ |
| Won value         | Sum of the amounts of deals now in a won stage, by the day they closed. This is not accounting revenue.                                          | Yes                | Yes    |
| Win rate          | Won ÷ (won + lost), for deals closed in the period                                                                                               | Yes                | Points |
| Average won deal  | Won value ÷ won deals that have an amount                                                                                                        | Yes                | Yes    |
| Sales cycle       | Average days from adding a deal to winning it. Deals closed within a minute of being added are left out, because they were added as already won. | Yes                | Yes    |
| Lost deals        | Deals now in a lost stage, by the day they closed                                                                                                | Yes                | Yes    |
| Open pipeline     | Sum of the amounts of all open deals                                                                                                             | No, as of now      | None   |
| Weighted pipeline | Sum of each open deal’s amount × the win chance of its stage                                                                                     | No, as of now      | None   |
| New leads         | Leads added in the period                                                                                                                        | Yes                | Yes    |
| Lead conversion   | Leads added in the period that are converted today ÷ leads added in the period                                                                   | Yes                | Points |
| Tasks completed   | Tasks completed in the period, for the chosen assignee                                                                                           | Yes                | Yes    |
| Overdue tasks     | Open tasks with a due date before today                                                                                                          | No, as of now      | None   |

Open pipeline, weighted pipeline and overdue tasks have no change because earlier values are not stored.

Lead conversion shows its change without a good or bad color. Leads in an earlier period have had longer to convert, so a lower number now does not mean conversion got worse.

## Won deals chart

Daily won value, grouped by day, week (starting Monday) or month. **Running total** adds each group to the ones before it, and **Each period** shows every group on its own.

The comparison lines up by position: its first day sits under the first day of the period. When the two periods differ in length, the last group takes the remaining days, so the totals always match the header.

**Target** is the sum of the workspace’s monthly targets, each spread evenly over the days of its month. Ten days of a 31-day month carry 10/31 of its target. It is shown only when every month in the period has a target in the chosen currency. Targets belong to the whole workspace, so choosing an owner, team or pipeline hides them.

## Forecast

The forecast covers the whole current calendar month or quarter and ignores the period filter. It is arithmetic, not a prediction.

| Line                | Definition                                                                                          |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| Won so far          | Won value closed in the month or quarter                                                            |
| Weighted open deals | Open deals with an expected close date in the month or quarter, amount × win chance of the stage    |
| Expected            | Won so far + weighted open deals                                                                    |
| Lowest to best      | From won so far, to won so far + the full amount of those open deals                                |
| Pipeline coverage   | Full amount of those open deals ÷ (target − won so far). Hidden without a target or once it is met. |

Open deals due before the month or quarter, and open deals with no close date, are left out. The widget says how many there are.

## Open pipeline

Open deals in each stage, in pipeline order: number, amount, weighted amount and average age. Age counts from the day the deal was added, because the time a deal entered its stage is not stored.

## Lead to won deal

One group of leads, those added in the period, followed forward to today. Each step includes every later one, so counts can only fall.

| Step                   | A lead counts when                              |
| ---------------------- | ----------------------------------------------- |
| Added                  | It was added in the period                      |
| Worked on              | Its status is no longer New                     |
| Qualified              | Its status is Qualified or Converted            |
| Converted to a contact | Its status is Converted                         |
| Has a deal             | The contact it became has at least one deal     |
| Won a deal             | The contact it became has at least one won deal |

Only the current status is stored. A lead that was qualified and later disqualified counts as worked on, and disqualified leads are also given on their own. The last two steps need the permission to read sales totals.

## Lead sources

The same group of leads by source, up to eight sources by number of leads; the rest are counted together. Upper and lower case and outer spaces do not separate sources. Leads without a source are listed as such.

**Won value** is the total of won deals on the contacts those leads became, in the chosen currency. Each lead counts its contact’s deals in full, so two leads merged into one contact both show that contact’s won value. There is no cost per lead or return on spend because the CRM stores no costs.

## Team results

For each member: open deals and amount, won and lost deals closed in the period, won value, win rate, leads added in the period and how many are qualified or converted, tasks completed in the period, and tasks overdue now. Records without an owner belong to no row. At most 500 members are listed, and the page says when there are more.

## Deals that need attention

Open deals with at least one of these reasons. The list starts with the earliest expected close date.

| Reason            | Rule                                         |
| ----------------- | -------------------------------------------- |
| Close date passed | Expected close date before today             |
| Overdue task      | An open task on the deal is due before today |
| No recent change  | The deal itself has not changed for 14 days  |
| No close date     | No expected close date                       |
| No value set      | No amount                                    |
| No owner          | No owner                                     |

A deal can have several reasons and is counted under each. All currencies are listed unless one is chosen. [Deal risk](DEAL_RISK_ANALYSIS.md) uses the same rules, with the UTC day.

## What stands out

Fixed rules that compare numbers already on the page. No AI is involved and nothing is predicted. Small samples stay silent, and at most four findings are shown.

| Finding       | Rule                                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| Target        | Won value is at least 5% above or below the target for the period                                              |
| Late deals    | One or more open deals are past their close date                                                               |
| Win rate      | It moved 5 points or more, with at least five closed deals in both periods                                     |
| Slow stage    | The average deal in a stage with three or more deals is at least 1.5 times older than the average open deal    |
| Strong source | A source with five or more leads and two or more conversions converts at least 1.5 times better than all leads |
| Overdue work  | A member has three or more overdue tasks                                                                       |

## Opening the records behind a number

A number that can be opened lists exactly the records it counted, because the list uses the same query rules as the total. Win rate, average won deal and sales cycle open the won deals.

## Differences from the Sales page

[Sales](SALES_INTELLIGENCE.md) reports one UTC calendar month. Home uses days in the workspace time zone. A deal closed near midnight at the start or end of a month can therefore fall in different months on the two pages.

## Not available

These need data the CRM does not keep, so Home does not show them: time in each stage, stage-to-stage conversion, change in open pipeline over time, targets for a member or team, cost per lead, and accounting revenue.

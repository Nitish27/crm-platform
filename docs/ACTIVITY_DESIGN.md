# Activity design

Why Activity (`/activities`) and each record's activity look and behave the way they do. See [Activities](ACTIVITIES.md) for permissions and the API.

![Activity page of the demo workspace in Compact view](screenshots/activity-log.png)

## What Activity is for

Activity answers one question: **what has been happening with our customers, and who is working on them?** Home answers "how are we doing?", and Tasks answers "what do I do next?".

Before this redesign, Activity was a flat list of cards. It could not say who did something or when it happened, there was no way to record a call or a meeting, and every card carried up to five buttons. Tasks appeared a second time with their own controls.

## The log

- **Every entry has an author.** A feed that cannot say who did what is not a team log. Workflows appear as **Automation**, so people can tell their own work from the system's.
- **Calls and meetings are first-class.** A call has an outcome, a direction and an optional length; a meeting has an outcome and an optional length. The outcome is a word in a colored badge, never color alone.
- **Ordered by when it happened.** Yesterday's call logged this morning sits under yesterday. When an entry was logged more than a minute later, it says so.
- **Grouped by day in the person's time zone**, under Today, Yesterday, weekday names for the past week, then full dates. Day headings and times always agree.
- **Compact is the default on the Activity page**, one line per entry, because the page is for scanning a team's week. **Detailed** adds the author's sentence, notes and record details. Record pages default to Detailed, because there people read the history.
- **Rows stay quiet.** Edit and More appear on hover or keyboard focus. Every action is also in the details panel, which is how touch screens reach them.
- **Tasks are events, not a second task list.** An entry says a task was created or finished and opens it in Tasks.

## Filters

The type chips carry counts, so the mix of work is visible before any click. People, record type, period and outcome sit in labelled menus that say what is chosen. The address keeps every filter, the view and the open entry, so a view can be reloaded or shared. Search text is left out because it may contain customer names. Counts stop at 1,000 and then read "1,000+", which keeps them cheap on large workspaces.

## Details panel

![An open call in the details panel](screenshots/activity-panel.png)

Selecting an entry opens it on the right, like a task on the Tasks board, so the feed keeps its place. The panel shows the outcome, direction, length, when it happened and was logged, who logged it, the record with its deal value and stage, and the notes. Its footer holds Edit, **Log another call** or meeting, Pin for notes, and Remove. Focus returns to the entry when the panel closes.

## Logging

**Log activity** opens one drawer for a call, meeting, note or file, with the type switch at the top. Choices that have an obvious default start filled in: Connected or Held, Outbound, and now. Quick buttons set common times and due dates. A call or meeting can add a follow-up task in the same step; the two are saved together or not at all, and the task is assigned to whoever logged the call. The drawer opens on its first field, keeps its title and buttons in view while the fields scroll, and a click beside it does not discard what was typed.

## Record pages

A record's activity reads top to bottom as now, next and before:

1. **A composer** that reads "Write a note about {name}…", with buttons to log a call or meeting, add a task or upload a file, and More for tags and conversation summaries.
2. **Up next:** the record's soonest open tasks, each one click from done, with Undo.
3. **The pinned note:** one per record, for the context everyone should read first.
4. **The history.** A company includes its contacts' and deals' activity, and a contact includes its deals', because that is where the work happens. A switch shows only the record itself. Related entries name the record they came from.

## Phone

Below 680 px of page width, the filter menus fold behind **Filters**, the type chips scroll in one line, and compact rows put the record under the title. Entries open with a tap. The page never scrolls sideways.

## Accessibility

The target is WCAG 2.2 AA.

- Types and outcomes are written in words beside their icons and colors.
- The feed announces how many entries it holds, and day groups are labelled lists.
- Focus returns to the entry when its panel closes, and to the opening button when the drawer closes.
- Motion follows the reduced-motion setting.

Automated checks cover the Activity page, the log drawer in both themes and a 320 px width. Screen readers have not been tested by hand.

## What other products do

These observations come from search summaries of help pages read on 16 December 2026. No product was used directly, and some pages may be out of date. Nothing was copied from their interfaces.

| Product     | Finding                                                                                                                                                                                                                       | What Activity does                                   |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Salesforce  | The [record timeline](https://trailhead.salesforce.com/content/learn/modules/lightning-experience-productivity/manage-your-tasks-events-and-email) puts upcoming and overdue work first, then past activity by month          | Up next sits above the history                       |
| HubSpot     | One-click [type filters](https://knowledge.hubspot.com/records/filter-activities-on-a-record-timeline) on the timeline, and [one pinned note](https://knowledge.hubspot.com/contacts/pin-a-note-in-a-record) per record       | Type chips with counts, and one pinned note          |
| Pipedrive   | "Activities" means planning: a [list](https://support.pipedrive.com/en/article/how-can-i-filter-my-activities-in-the-list-view) and a [calendar](https://support.pipedrive.com/en/article/calendar-view) of what is scheduled | Planning stays on the Tasks board                    |
| Attio       | The record's [activity](https://attio.com/help/reference/managing-your-data/records/create-and-view-records) mixes notes, changes and upcoming tasks                                                                          | One feed for every type                              |
| Close       | Its [activities](https://developer.close.com/api/resources/activities/list) store when an entry was added and when it happened                                                                                                | Stores both, and shows both when they differ         |
| Zoho        | [Split one Activities module](https://help.zoho.com/portal/en/community/topic/track-and-monitor-sales-activities-with-the-all-new-tasks-calls-and-meetings-modules?page=1) into Tasks, Calls and Meetings                     | Keeps one log, with type chips instead of modules    |
| LeadSquared | [Lead history](https://help.leadsquared.com/lead-details/) is grouped by date, and activity types can carry a direction                                                                                                       | Groups by day; calls have an outcome and a direction |

## Not built

| Idea                                  | What it needs first                                                  |
| ------------------------------------- | -------------------------------------------------------------------- |
| Mailbox and calendar sync in the feed | A connected mailbox and a rule for whose messages a member may read  |
| Deal stage and owner changes          | A stored history of field changes                                    |
| Linking a call to its follow-up task  | A link between the two records, shown on both                        |
| @mentions in notes                    | Notification rules and a member picker inside the text               |
| Custom activity types                 | A rule for how each type counts in reports and filters               |
| Keyboard shortcuts for logging        | An app-wide shortcut system that does not clash with screen readers  |
| A full-text index for search          | Search volumes that justify it; search matches titles and text today |

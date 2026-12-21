# Activities

Activity is the team's log of what happened with each customer. It holds calls, meetings, notes, tasks, tags and files, and every entry says who added it and when it happened. **Activity** in the sidebar shows entries across every record you can read. Each lead, contact, company and deal shows its own entries in an **Activity** section below its fields. See [Activity design](ACTIVITY_DESIGN.md) for why it looks and behaves this way.

## The Activity page

The page opens on everyone's entries, newest first, grouped by day in your time zone. Use:

- **Type chips** with counts: All, Calls, Meetings, Notes, Tasks, Files and Tags. Counts above 1,000 read "1,000+".
- **People:** Everyone, Only mine, one teammate, or Automations. Choosing a teammate needs permission to read members.
- **Record:** leads, contacts, companies or deals.
- **When:** any time, today, the last 7 days or the last 30 days.
- **Outcome:** a call or meeting outcome.
- **Search** across titles and text.
- **Compact** (one line per entry, the default) or **Detailed** (with notes and record details).

The address keeps every choice except the search text, so a filtered view can be shared. Select an entry to open its details on the right: outcome, direction, length, when it happened and was logged, who logged it, its record, its notes, and a download for files. Tasks open in [Tasks](TASKS_DESIGN.md) instead. On phones the filters fold behind **Filters**, and entries open with a tap.

## Logging calls and meetings

Choose **Log activity**, then **Log a call**, **Log a meeting**, **Add a note** or **Upload a file**. On a record, use the buttons in its composer instead.

- **A call** has an outcome (Connected, Left voicemail, No answer, Busy or Wrong number), a direction (Outbound or Inbound), a summary, optional notes, and optional minutes.
- **A meeting** has an outcome (Held, No-show, Rescheduled or Cancelled), a summary, optional notes and optional minutes.
- **When** defaults to now. Quick choices set 15 minutes ago, 1 hour ago or yesterday. A time cannot be more than five minutes ahead or before 2000. Lengths are whole minutes up to 1,440.
- **Add a follow-up task** creates a task for you on the same record, with a due date. The call or meeting and its task are saved together, or neither is saved.

Entries are ordered by when they happened. Notes, tasks, tags and files happen when they are added. An entry logged more than a minute after it happened also shows when it was logged.

## Authors

Every new entry stores the member who added it and a copy of their name. Entries created by workflows say **Automation**. You always see your own entries as "You". Other people's names need permission to read members; without it, they read "A teammate". When a member is removed, their entries keep the name they had at removal. Entries from before this change take their author from the audit history; any with no audit entry show no author.

## Record activity

A record's **Activity** section shows, in order:

1. **A composer:** write a note, log a call or meeting, add a task, upload a file, or use **More ways to add** to add a tag or summarize a conversation.
2. **Up next:** the record's five soonest open tasks. Tick one to complete it, with **Undo** in the confirmation.
3. **The pinned note,** if there is one.
4. **The history,** with type chips, in Detailed view by default.

A company's history includes its contacts' and deals' activity, and a contact's includes its deals'. Turn off **Include its contacts and deals** (or **Include their deals**) to see only the record itself. Entries from a related record say which record they came from.

## Pinned notes

Pin a note from its menu or its details panel to keep it at the top of its record. A record has one pinned note: pinning another unpins the first.

## Tasks and tags

A new task starts assigned to its creator. Add a due date and mark the task complete when the follow-up is done. Set a priority of High, Normal, or Low; Normal is the default.

**Tasks** shows the same work as a board or a list. **My tasks** holds tasks assigned to you, and **Everyone** holds every task on a record you can read. Group them by:

- **Status:** To do, In progress, Waiting, or Done. Done shows the last 14 days until you choose **Show older**.
- **Due date:** Overdue, Today, Next 7 days, Later, or No date, using the workspace time zone.
- **Assignee:** available under **Everyone** to members who can read the member list.

Drag a card or use its **Move** button to change its status, due date, or assignee. Nothing can be moved to Overdue. Tick a task to complete it. Each of these changes offers **Undo**. A reopened task returns to the status it had before it was completed. See [Tasks design](TASKS_DESIGN.md).

Owners, Admins, and Managers can assign tasks to eligible workspace members. An assignee must have activity write access and be able to read the parent record. Removing a member clears their assignments and increments affected task revisions.

Use tags to label a record. Tag names are unique within that record regardless of capitalization.

## Notes and attachments

Notes accept up to 8,000 characters of plain text. Authorized editors can change the title or text. Attachment uploads support PDF, PNG, JPEG, and UTF-8 plain text, up to 1 MiB per file. Each record holds up to ten files, and each workspace holds up to 64 MiB of file content. Downloads check the current workspace, activity grant, and parent-record grant. Deleting a parent record removes its activities and attachment bytes.

## Permissions

| Action                                                                     | Owner | Admin | Manager | Member | Viewer |
| -------------------------------------------------------------------------- | ----- | ----- | ------- | ------ | ------ |
| View activities and download attachments                                   | Yes   | Yes   | Yes     | Yes    | Yes    |
| Log calls and meetings, add activities, edit them, pin notes, finish tasks | Yes   | Yes   | Yes     | Yes    | —      |
| Assign or clear another task assignee                                      | Yes   | Yes   | Yes     | —      | —      |
| Remove calls, meetings, notes, tasks, tags, and files                      | Yes   | Yes   | —       | —      | —      |

Each action also requires read access to the parent record, and a related record's entries appear only to members who can read that record. Audit history records `activity.created` for each new entry (a call and its follow-up task separately) and `activity.updated` for edits and pins. It omits titles, descriptions, filenames, and file contents.

## API

Paths start with `/api/v1/organizations/{organizationId}/activities`. Writes use exact-Origin JSON and the session-bound CSRF proof.

| Method | Path suffix      | Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | Collection       | Optional q, cursor, limit, and kind, newest first by when each entry happened. Supply recordKind and recordId together to scope a timeline; add related=true on a company or contact to include its related records, or pinned=true for its pinned note. Filter with author (`me`, `automation` or a membership ID), recordType, from and to (ISO instants, from inclusive), and outcome. For tasks, use kind=TASK with any of mine, taskState, taskStatus, due, priority, and assignee (a membership ID or `unassigned`). Use completedDays for recently finished tasks, and sort=due or sort=completed for order. |
| GET    | `/counts`        | The number of entries of each type, and of all, for the same filters except kind. Each count stops at 1,001.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| GET    | `/tasks/summary` | Counts of open, overdue, due-today, and high-priority open tasks for scope=mine or scope=all. With scope=all, also the people with open tasks when the member can read members.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| GET    | `/{id}`          | One activity.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| POST   | Collection       | Create a CALL, MEETING, NOTE, TASK, or TAG with a record object containing kind and id. A call needs outcome, direction, title and occurredAt; a meeting needs outcome, title and occurredAt. Both accept body, durationMinutes, and a followUp object with title and dueDate. A task also accepts status and priority.                                                                                                                                                                                                                                                                                             |
| PATCH  | `/{id}`          | Edit with the entry's kind and current revision. Calls and meetings accept title, body, occurredAt, outcome, durationMinutes, and for calls direction. A note accepts pinned. Set status or priority on a task, or set completed to true or false to complete or reopen it. Send status or completed, not both. Use assigneeMembershipId to assign a task.                                                                                                                                                                                                                                                          |
| DELETE | `/{id}`          | Remove an activity with its current revision.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| POST   | `/files`         | Upload name, base64 content, and a record object. The response returns metadata.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GET    | `/{id}/file`     | Download the authenticated attachment as binary.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

Each activity in a response carries author (membership ID and name, or null), source (`MEMBER` or `AUTOMATION`), occurredAt, outcome, direction, durationMinutes and pinned. Task dates use `YYYY-MM-DD`. A stale revision returns `CRM_RECORD_CONFLICT`. Reopen the form to load the latest version. Apply migrations `202612010004_record_activities`, `202612140001_task_board` and `202612160001_activity_log` using `pnpm db:migrate`.

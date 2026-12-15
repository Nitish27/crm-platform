# Activities

Open a lead, contact, company, or deal and scroll to **Activity timeline**. Add a note, task, tag, or file. The timeline shows the record’s activities newest first, with search, type filters, and paging. **Activity** in the sidebar shows the same entries across records you can read.

## Tasks and tags

A new task starts assigned to its creator. Add a due date and mark the task complete when the follow-up is done. Set a priority of High, Normal, or Low; Normal is the default.

**Tasks** shows the same work as a board or a list. **My tasks** holds tasks assigned to you, and **Everyone** holds every task on a record you can read. Group them by:

- **Status:** To do, In progress, Waiting, or Done. Done shows the last 14 days until you choose **Show older**.
- **Due date:** Overdue, Today, Next 7 days, Later, or No date, using the workspace time zone.
- **Assignee:** available under **Everyone** to members who can read the member list.

Drag a card or use its **Move** button to change its status, due date, or assignee. Nothing can be moved to Overdue. Tick a task to complete it. Each of these changes offers **Undo**. A reopened task returns to the status it had before it was completed. See [Tasks design](TASKS_DESIGN.md).

Owners, Admins, and Managers can assign tasks to eligible workspace members. An assignee must have activity write access and be able to read the parent record. Removing a member clears their assignments and increments affected task revisions.

Use tags to label a record. Tag names are unique within that record regardless of capitalization. Tags appear in the timeline, and the Tag filter shows just the labels.

## Notes and attachments

Notes accept up to 8,000 characters of plain text. Authorized editors can change the title or text. Attachment uploads support PDF, PNG, JPEG, and UTF-8 plain text, up to 1 MiB per file. Each record holds up to ten files, and each workspace holds up to 64 MiB of file content. Downloads check the current workspace, activity grant, and parent-record grant. Deleting a parent record removes its activities and attachment bytes.

| Action                                                  | Owner | Admin | Manager | Member | Viewer |
| ------------------------------------------------------- | ----- | ----- | ------- | ------ | ------ |
| View activities and download attachments                | Yes   | Yes   | Yes     | Yes    | Yes    |
| Add activities, edit notes or tasks, and complete tasks | Yes   | Yes   | Yes     | Yes    | —      |
| Assign or clear another task assignee                   | Yes   | Yes   | Yes     | —      | —      |
| Remove notes, tasks, tags, and files                    | Yes   | Yes   | —       | —      | —      |

Each action also requires read access to the parent record. Audit history captures the operation and activity ID. It omits titles, descriptions, filenames, and file contents.

## API

Paths start with `/api/v1/organizations/{organizationId}/activities`. Writes use exact-Origin JSON and the session-bound CSRF proof.

| Method | Path suffix      | Behavior                                                                                                                                                                                                                                                                                                                    |
| ------ | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | Collection       | Optional q, cursor, limit, and kind. Supply recordKind and recordId together to scope a timeline. For tasks, use kind=TASK with any of mine, taskState, taskStatus, due, priority, and assignee (a membership ID or `unassigned`). Use completedDays for recently finished tasks, and sort=due or sort=completed for order. |
| GET    | `/tasks/summary` | Counts of open, overdue, due-today, and high-priority open tasks for scope=mine or scope=all. With scope=all, also the people with open tasks when the member can read members.                                                                                                                                             |
| GET    | `/{id}`          | One activity.                                                                                                                                                                                                                                                                                                               |
| POST   | Collection       | Create a NOTE, TASK, or TAG with a record object containing kind and id. A task also accepts status and priority.                                                                                                                                                                                                           |
| PATCH  | `/{id}`          | Edit a note or task with its kind and current revision. Set status or priority on a task, or set completed to true or false to complete or reopen it. Send status or completed, not both. Use assigneeMembershipId to assign a task.                                                                                        |
| DELETE | `/{id}`          | Remove an activity with its current revision.                                                                                                                                                                                                                                                                               |
| POST   | `/files`         | Upload name, base64 content, and a record object. The response returns metadata.                                                                                                                                                                                                                                            |
| GET    | `/{id}/file`     | Download the authenticated attachment as binary.                                                                                                                                                                                                                                                                            |

Task dates use `YYYY-MM-DD`. A stale revision returns `CRM_RECORD_CONFLICT`. Reopen the form to load the latest version. Apply migrations `202612010004_record_activities` and `202612140001_task_board` using `pnpm db:migrate`.

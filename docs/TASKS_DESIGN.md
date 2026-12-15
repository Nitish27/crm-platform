# Tasks design

Why Tasks (`/tasks`) looks and behaves the way it does. See [Activities](ACTIVITIES.md) for permissions and the API.

![Tasks board of the demo workspace](screenshots/tasks-board.png)

## What Tasks is for

Tasks answers three questions:

1. What do I have to do now, and what is late?
2. What has started, and what is waiting for someone else?
3. Who has too much to do?

Before this redesign, Tasks was one list with a menu for open, completed or overdue. A task was only open or completed, so nobody could see what had started or was blocked.

## Board and list

Both layouts show the same groups, filters and counts.

| Group by | Groups                                                  | What moving a task there changes                                                                                   |
| -------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Status   | To do, In progress, Waiting, Done                       | Its status; Done completes it                                                                                      |
| Due date | Overdue, Today, Next 7 days, Later, No date             | Its due date: today, tomorrow, eight days from now, or none. Nothing can be moved to Overdue                       |
| Assignee | The 20 people with the most open tasks, then Unassigned | Who does it. Offered under **Everyone** to members who can read the member list; moving needs permission to assign |

- **The board** shows work moving. **The list** suits a long review, because every column lines up.
- **My tasks** opens first. **Everyone** covers every task on a record the member can read.
- **Overdue**, **Due today** and **High priority** are one click, each with its count.
- **Cards are sorted by due date**, so the next thing to do is at the top. There is no manual order.
- **Done shows the last 14 days**, newest first, and can show older tasks. Finished work stays visible without burying the rest.

## Cards

A card shows what a salesperson needs in order to choose the next task: the task, the customer or deal it is about, what that deal is worth, when it is due, and who does it. Low and Normal priority are not labeled on a card, so High stands out.

Selecting the title opens the task in a panel beside the board. Status, priority, due date and assignee can be changed there without opening a form.

## Interaction

- **Every move has a button.** Dragging is a shortcut for **Move**, which works by keyboard and touch.
- **Changes show at once, and say so when they fail.** If someone else changed the task first, the card goes back, and a message says that the task was not changed.
- **Completing and moving offer Undo.** A reopened task returns to the status it had.
- **Add task opens one drawer, from the header or a column.** A column fills in what it means: in Waiting the task starts as Waiting, and in No date it has no due date. Otherwise it is due today and assigned to its author. Every value is visible and can be changed before saving.
- **The drawer opens on the right, like a task’s details**, so the navigation stays put and both are found in the same place. Its title and buttons stay in view while the fields scroll. A click beside it does not discard what was typed.
- **The address keeps the layout, grouping, filter and open task**, so a view can be reloaded or shared. Search text is left out because it may contain customer names.

## What counts as done

Done is the completion time that tasks already had, not a fourth stored status. Home, deal warnings and reports therefore agree with the board about what is finished or late.

Four statuses are the same in every workspace. Waiting is separate from In progress because the next step differs: chase someone, or do the work.

## Phone

Below 680 px of page width, the board shows one column at a time, with the groups and their counts above it. The list folds the record and due date under the task. The page never scrolls sideways.

## Accessibility

The target is WCAG 2.2 AA.

- Status and lateness are written in words, never shown by color alone.
- Focus returns to the card when its panel closes.
- Motion follows the reduced-motion setting.

Automated checks cover the board, list and panel in both themes. Screen readers have not been tested by hand.

## What other products do

These observations come from search summaries of help pages and forums read on 14 December 2026. No product was used directly, and some pages may be out of date. Nothing was copied from their interfaces.

| Product    | Finding                                                                                                                                                                           | What Tasks does                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Jira       | Boards have [quick filters and swimlanes](https://support.atlassian.com/jira-software-cloud/docs/configure-a-company-managed-board/), and cards can show up to three extra fields | Has quick filters with counts, and keeps cards short |
| HubSpot    | Users are [asking for the task board back](https://community.hubspot.com/t5/HubSpot-Ideas/Bring-back-the-task-drag-amp-drop-board-view/idi-p/393136)                              | Has a board with dragging                            |
| Salesforce | Its [Kanban view](https://help.salesforce.com/apex/HTViewHelpDoc?id=kanban.htm) leaves out tasks                                                                                  | The same                                             |
| Attio      | [Groups tasks](https://attio.com/help/reference/productivity-collaborating/tasks) by due date or assignee                                                                         | Groups by both, and by status                        |
| Linear     | [Switches between board and list](https://linear.app/docs/display-options)                                                                                                        | Keeps the same groups and filters in both            |
| Asana      | Suggests [Today, This week and Later](https://help.asana.com/s/article/maximize-productivity-with-my-tasks)                                                                       | Fills these groups from the due date, with no upkeep |

## Not built

| Idea                             | What it needs first                                                   |
| -------------------------------- | --------------------------------------------------------------------- |
| Custom statuses for a workspace  | A rule for what each one means to Home, deal warnings and reports     |
| Manual order of cards            | A stored position, and a decision on whose order a shared board shows |
| Changing several tasks at once   | A bulk write with one answer for each task                            |
| Subtasks, comments and reminders | New records and notification rules                                    |
| Recurring tasks                  | A schedule, and a rule for what happens when one is missed            |

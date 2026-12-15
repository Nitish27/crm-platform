# Tasks board design

Approved on 2026-12-14 from a clickable mockup. The product description lives in `docs/TASKS_DESIGN.md`; this file records the decision.

## Why

Tasks was a plain list with one status menu. Members could not see what is in progress or blocked, could not plan their week, and had to open each task to change it. The page should be as clear and quick as the sales dashboard.

## Approaches

1. **Add a status and a priority to tasks. Chosen.** Gives a real board. Needs a migration.
2. Use only today's data. No migration, but columns could only be due dates or people.

## Decisions

- Four fixed statuses: To do, In progress, Waiting, Done. Three priorities: High, Normal, Low.
- The database stores the open stage only. Done is `completedAt`, so Home, deal signals and reports keep one definition of a finished task. A reopened task returns to the stage it had.
- Existing open tasks become To do, completed ones are Done, and all get Normal priority.
- The board groups by status, due date or assignee. A list shows the same groups.
- Cards are sorted by due date. The Done column shows the last 14 days, newest first, with a way to see older ones.
- Moving works by dragging and by a menu, and offers Undo.
- The address keeps the view, filters and open task, so a page can be shared or reloaded.

## Changed from the mockup

- "This week" is "Next 7 days", because a week starts on different days in different regions and is nearly empty by its end.
- **Add task**, in the header and in a column, opens one drawer on the right. The first version had an inline form in the column; the owner found it cramped on 2026-12-15, and it was replaced.

## Not included

Custom columns, manual card order, subtasks, comments, recurring tasks and bulk changes.

## A failure would be

Home and the board disagreeing about what is done or overdue; a move that looks saved and is not; a board that only works with a mouse; or a filter that shows a task the member may not read.

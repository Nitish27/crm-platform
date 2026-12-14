# Tasks board implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the Tasks list with a board and grouped list backed by a real status and priority.

**Architecture:** `RecordActivity` gains `stage` and `priority`. The activities list endpoint gains task filters, and two read endpoints supply the page summary and one activity. The web page derives its groups from one definition that both layouts use.

**Tech stack:** Existing only. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-14-tasks-board-design.md`

## Global constraints

- Tenant and grant predicates repeat in every read; writes stay in `CollaborationTransactions` with revisions and audit.
- Controls come from `@crm/ui`. Status is never shown by color alone.
- WCAG 2.2 AA, both themes, no sideways page scroll at 320 px.
- Prettier, ESLint with no warnings, and type checking pass.

## Review focus

- Someone else changed the task: the move is refused, the card returns, and the message says so.
- A Viewer, or a Member grouping by assignee: no drag, no move menu, no false success.
- The workspace day differs from the browser's day: overdue and Today follow the workspace.
- More cards than one page in a column: the count is the true total and the rest can be loaded.
- Completing then undoing: the task returns to its earlier status.

## Tasks

1. **Contracts, schema and API.** `packages/contracts/src/activities.ts`, migration `202612140001_task_board`, `apps/api/src/activities/*`. Tests: `apps/api/test/task-board.integration.spec.ts`.
2. **Web logic.** `apps/web/src/features/tasks/{task-search,task-groups,task-format}.ts` with unit tests.
3. **Web page.** `tasks-page`, `task-board`, `task-column`, `task-card`, `task-list`, `task-sheet`, `task-composer`, `use-task-actions`, `tasks.css`; router; priority in `ActivityForm`; status in the timeline.
4. **Demo data, browser tests and docs.** `apps/api/demo`, `e2e/tasks.spec.ts`, `e2e/activities.spec.ts`, `docs/TASKS_DESIGN.md`, `docs/ACTIVITIES.md`, `docs/PROGRESS.md`.

Each task: failing test, implementation, passing test, then type check and lint. Nothing is committed until asked.

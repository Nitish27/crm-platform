import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import {
  Button,
  FilterChip,
  Input,
  Segmented,
  Skeleton,
  StatusMessage,
  toast,
} from '@crm/ui';
import type { ActivityView, TaskSummary } from '@crm/contracts';
import { currentData } from '../../app/current-data';
import { useSearchInput } from '../../app/use-search-input';
import { ActivityForm } from '../activities/activity-form';
import { RemoveActivity } from '../activities/remove-activity';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { useRegionalFormat } from '../settings/use-regional-format';
import { TaskBoard } from './task-board';
import { summaryText } from './task-format';
import { taskGroups, type TaskPatch } from './task-groups';
import { TaskDrawer } from './task-drawer';
import { TaskList } from './task-list';
import {
  parseTaskSearch,
  resolveTaskView,
  type TaskSearch,
  type TaskView,
} from './task-search';
import { TaskSheet } from './task-sheet';
import { taskSummaryOptions } from './tasks-api';
import { TaskBoardContext, type TaskBoardState } from './use-task-board';
import { useTaskActions } from './use-task-actions';
import './tasks.css';

const ADD_ID = 'task-add';
const scopes = { mine: 'My tasks', all: 'Everyone' } as const;
const shows = {
  overdue: 'Overdue',
  today: 'Due today',
  high: 'High priority',
} as const;

export function TasksPage() {
  return (
    <CollaborationAccess permission="activities.read">
      {(context) => <Tasks context={context} />}
    </CollaborationAccess>
  );
}

type Form =
  | { kind: 'add'; returnFocus: string; start?: TaskPatch }
  | { kind: 'edit' | 'remove'; task: ActivityView };

function Tasks({ context }: { context: CollaborationContext }) {
  const navigate = useNavigate();
  const address = parseTaskSearch(useSearch({ strict: false }));
  const { permissions, membershipId } = context.access;
  const view = resolveTaskView(address, permissions);
  const format = useRegionalFormat();
  const { input, setInput, search } = useSearchInput();
  const summary = useQuery(taskSummaryOptions(context, view.scope));
  const data = currentData(summary);
  const { pending, change } = useTaskActions(context);
  const [dragged, drag] = useState<ActivityView | null>(null);
  const [form, setForm] = useState<Form>();

  const go = (next: {
    [Key in keyof TaskSearch]?: TaskSearch[Key] | undefined;
  }) =>
    void navigate({
      to: '/tasks',
      // From the newest address, as two quick choices can share one drawing.
      search: (latest: object) => parseTaskSearch({ ...latest, ...next }),
      replace: true,
      resetScroll: false,
    });
  const canWrite = permissions.includes('activities.write');
  const seesPeople = permissions.includes('members.read');
  const state: TaskBoardState | null = data
    ? {
        context,
        view,
        search,
        today: data.today,
        format,
        groups: taskGroups({
          view,
          today: data.today,
          me: membershipId,
          people: data.assignees ?? [],
        }),
        pending,
        change: (task, patch, message) => void change(task, patch, message),
        canWrite,
        canMove:
          canWrite &&
          (view.group !== 'assignee' || permissions.includes('crm.assign')),
        seesPeople,
        openTask: (task) => go({ task }),
        addTask: (returnFocus, start) =>
          setForm({ kind: 'add', returnFocus, start }),
        dragged,
        drag,
      }
    : null;

  return (
    <div className="task-page">
      <header className="task-header">
        <div>
          <h1 tabIndex={-1}>Tasks</h1>
          {data ? (
            <p>{summaryText(data.counts, format.locale)}</p>
          ) : (
            summary.isPending && <Skeleton className="task-summary-loading" />
          )}
        </div>
        <div>
          <Segmented
            label="Layout"
            value={view.layout}
            options={[
              { value: 'board', label: 'Board' },
              { value: 'list', label: 'List' },
            ]}
            onValueChange={(layout) => go({ layout })}
          />
          {canWrite && (
            <Button
              id={ADD_ID}
              onClick={() => setForm({ kind: 'add', returnFocus: ADD_ID })}
            >
              <Plus size={16} aria-hidden="true" /> Add task
            </Button>
          )}
        </div>
      </header>
      <nav className="ui-tabs-list" aria-label="Whose tasks">
        {(['mine', 'all'] as const).map((scope) => (
          <Link
            key={scope}
            className="ui-tab"
            to="/tasks"
            search={(latest: object) =>
              parseTaskSearch({ ...latest, scope, task: undefined })
            }
            replace
            resetScroll={false}
            activeProps={{}}
            aria-current={scope === view.scope ? 'page' : undefined}
            data-state={scope === view.scope ? 'active' : 'inactive'}
          >
            {scopes[scope]}
          </Link>
        ))}
      </nav>
      <TaskToolbar
        view={view}
        counts={data?.counts}
        canGroupByPerson={view.scope === 'all' && seesPeople}
        input={input}
        setInput={setInput}
        number={format.number}
        go={go}
      />
      {summary.isError && (
        <StatusMessage
          tone={data ? 'warning' : 'error'}
          title={
            data ? 'These counts may be out of date' : 'Tasks could not load'
          }
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void summary.refetch()}
            >
              Try again
            </Button>
          }
        >
          {summary.error.message}
        </StatusMessage>
      )}
      {!data && summary.isPending && (
        <div className="task-board" role="status" aria-label="Loading tasks">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="task-column-loading" />
          ))}
        </div>
      )}
      {state && (
        <TaskBoardContext value={state}>
          {view.group === 'assignee' && data!.moreAssignees > 0 && (
            <p className="task-note">
              Showing the people with the most open tasks.{' '}
              {format.number(data!.moreAssignees)} more have some.
            </p>
          )}
          {view.layout === 'board' ? (
            <TaskBoard key={view.group} />
          ) : (
            <TaskList />
          )}
          {address.task && !form && (
            <TaskSheet
              key={address.task}
              id={address.task}
              close={() => go({ task: undefined })}
              edit={(task) => setForm({ kind: 'edit', task })}
              remove={(task) => setForm({ kind: 'remove', task })}
            />
          )}
        </TaskBoardContext>
      )}
      {form?.kind === 'add' && (
        <TaskDrawer
          context={context}
          today={data?.today}
          start={form.start}
          returnFocus={form.returnFocus}
          close={() => setForm(undefined)}
          openTask={(task) => go({ task })}
        />
      )}
      {form?.kind === 'edit' && (
        <ActivityForm
          context={context}
          kind="TASK"
          record={form.task.record}
          activity={form.task}
          returnFocus={ADD_ID}
          close={() => setForm(undefined)}
        />
      )}
      {form?.kind === 'remove' && (
        <RemoveActivity
          context={context}
          activity={form.task}
          close={() => setForm(undefined)}
          onRemoved={() => {
            setForm(undefined);
            go({ task: undefined });
            toast.success('Task removed');
          }}
        />
      )}
    </div>
  );
}

function TaskToolbar({
  view,
  counts,
  canGroupByPerson,
  input,
  setInput,
  number,
  go,
}: {
  view: TaskView;
  counts: TaskSummary['counts'] | undefined;
  canGroupByPerson: boolean;
  input: string;
  setInput: (value: string) => void;
  number: (value: number) => string;
  go: (next: {
    show?: TaskView['show'] | undefined;
    group?: TaskView['group'];
  }) => void;
}) {
  return (
    <div className="task-toolbar">
      <Input
        type="search"
        aria-label="Search tasks"
        placeholder="Search tasks"
        maxLength={100}
        value={input}
        onChange={(event) => setInput(event.target.value)}
      />
      <div role="group" aria-label="Filter tasks" className="task-chips">
        <FilterChip
          pressed={!view.show}
          onClick={() => go({ show: undefined })}
        >
          All
        </FilterChip>
        {(['overdue', 'today', 'high'] as const).map((show) => (
          <FilterChip
            key={show}
            pressed={view.show === show}
            count={counts && number(counts[show])}
            onClick={() => go({ show: view.show === show ? undefined : show })}
          >
            {shows[show]}
          </FilterChip>
        ))}
      </div>
      <div className="task-group-by">
        <span aria-hidden="true">Group by</span>
        <Segmented
          label="Group by"
          value={view.group}
          options={[
            { value: 'status', label: 'Status' },
            { value: 'due', label: 'Due date' },
            ...(canGroupByPerson
              ? [{ value: 'assignee' as const, label: 'Assignee' }]
              : []),
          ]}
          onValueChange={(group) => go({ group })}
        />
      </div>
    </div>
  );
}

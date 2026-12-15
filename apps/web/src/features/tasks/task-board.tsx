import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@crm/ui';
import { TaskCard } from './task-card';
import { GroupMark } from './group-mark';
import { TaskGroupBody } from './task-group-body';
import {
  DONE_DAYS,
  groupKeyOf,
  type TaskFilter,
  type TaskGroup,
} from './task-groups';
import { useTaskBoard, useTaskGroup } from './use-task-board';

/** Columns side by side, or one at a time when there is no room for more. */
export function TaskBoard() {
  const { groups } = useTaskBoard();
  const [chosen, setChosen] = useState<string>();
  const current =
    groups.find(({ key }) => key === chosen)?.key ?? groups[0]?.key;
  return (
    <>
      <div className="task-tabs" role="group" aria-label="Column">
        {groups.map((group) => (
          <ColumnTab
            key={group.key}
            group={group}
            pressed={group.key === current}
            onClick={() => setChosen(group.key)}
          />
        ))}
      </div>
      <div className="task-board" role="region" aria-label="Task board">
        {groups.map((group) => (
          <TaskColumn
            key={group.key}
            group={group}
            current={group.key === current}
          />
        ))}
      </div>
    </>
  );
}

function ColumnTab({
  group,
  pressed,
  onClick,
}: {
  group: TaskGroup;
  pressed: boolean;
  onClick: () => void;
}) {
  const { format } = useTaskBoard();
  const { total, ready } = useTaskGroup(group);
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick}>
      {group.title}
      <strong>{ready ? format.number(total) : '–'}</strong>
    </button>
  );
}

/** The Done column without its limit of days. */
function allFinished(filter: TaskFilter): TaskFilter {
  const all = { ...filter };
  delete all.completedDays;
  return all;
}

function TaskColumn({
  group,
  current,
}: {
  group: TaskGroup;
  current: boolean;
}) {
  const {
    view,
    today,
    format,
    canWrite,
    canMove,
    addTask,
    dragged,
    drag,
    change,
  } = useTaskBoard();
  const addId = `task-add-${group.key}`;
  const [over, setOver] = useState(false);
  const [older, setOlder] = useState(false);
  const recent = Boolean(group.filter?.completedDays);
  const data = useTaskGroup(
    group,
    older && group.filter ? allFinished(group.filter) : group.filter,
  );
  const accepts =
    dragged !== null &&
    group.patch !== null &&
    groupKeyOf(dragged, view.group, today) !== group.key;
  // A filter could hide the new task at once, so add those from the header.
  const canAdd =
    canWrite &&
    !view.show &&
    group.patch !== null &&
    group.key !== 'DONE' &&
    (view.group !== 'assignee' || canMove);
  return (
    <section
      className="task-column"
      aria-label={group.title}
      data-current={current}
      data-over={accepts && over}
      onDragOver={(event) => {
        if (!accepts) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOver(false);
      }}
      onDrop={(event) => {
        if (!accepts) return;
        event.preventDefault();
        setOver(false);
        drag(null);
        change(dragged, group.patch!, `Moved to ${group.title}`);
      }}
    >
      <header>
        <GroupMark group={group} />
        <h2>{group.title}</h2>
        <span>{data.ready && format.number(data.total)}</span>
      </header>
      <TaskGroupBody title={group.title} empty={group.empty} group={data}>
        <ul className="task-cards" aria-label={`${group.title} tasks`}>
          {data.tasks.map((task) => (
            <TaskCard key={task.id} task={task} group={group} />
          ))}
        </ul>
      </TaskGroupBody>
      {canAdd && (
        <Button
          id={addId}
          size="sm"
          variant="ghost"
          className="task-add"
          onClick={() => addTask(addId, group.patch!)}
        >
          <Plus size={15} aria-hidden="true" /> Add task
          <span className="sr-only"> to {group.title}</span>
        </Button>
      )}
      {recent && (
        <div className="task-note">
          <p>{older ? 'All finished tasks' : `Last ${DONE_DAYS} days`}</p>
          <Button size="sm" variant="ghost" onClick={() => setOlder(!older)}>
            {older ? 'Show recent only' : 'Show older'}
          </Button>
        </div>
      )}
    </section>
  );
}

import { Avatar } from '@crm/ui';
import type { ActivityView } from '@crm/contracts';
import type { TaskGroup } from './task-groups';
import {
  TaskCheck,
  TaskDue,
  TaskMove,
  TaskPriorityBadge,
  TaskRecord,
  TaskTitle,
} from './task-parts';
import { useTaskBoard } from './use-task-board';

export function TaskCard({
  task,
  group,
}: {
  task: ActivityView;
  group: TaskGroup;
}) {
  const { canMove, dragged, drag, pending, seesPeople } = useTaskBoard();
  const saving = pending[task.id]?.saving ?? false;
  return (
    <li
      className="task-card"
      draggable={canMove && !saving}
      data-dragged={dragged?.id === task.id}
      aria-busy={saving}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', task.title);
        drag(task);
      }}
      onDragEnd={() => drag(null)}
    >
      <div className="task-card-title">
        <TaskCheck task={task} />
        <TaskTitle task={task} />
        <TaskMove task={task} group={group} />
      </div>
      <TaskRecord task={task} />
      <div className="task-card-foot">
        <TaskDue task={task} />
        <TaskPriorityBadge task={task} />
        {seesPeople && task.assignee && (
          <span title={task.assignee.name}>
            <Avatar name={task.assignee.name} size="sm" />
            <span className="sr-only">Assigned to {task.assignee.name}</span>
          </span>
        )}
      </div>
    </li>
  );
}

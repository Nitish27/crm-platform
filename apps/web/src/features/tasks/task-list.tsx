import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@crm/ui';
import { TASK_STATUS_LABELS } from '@crm/contracts';
import { GroupMark } from './group-mark';
import { TaskGroupBody } from './task-group-body';
import type { TaskGroup } from './task-groups';
import {
  TaskCheck,
  TaskDue,
  TaskMove,
  TaskPriorityBadge,
  TaskRecord,
  TaskTitle,
} from './task-parts';
import { useTaskBoard, useTaskGroup } from './use-task-board';

export function TaskList() {
  const { groups } = useTaskBoard();
  return (
    <div className="task-list">
      {groups.map((group) => (
        <TaskSection key={group.key} group={group} />
      ))}
    </div>
  );
}

function TaskSection({ group }: { group: TaskGroup }) {
  const { view, format, seesPeople, canMove } = useTaskBoard();
  const data = useTaskGroup(group);
  const showStatus = view.group !== 'status';
  const showPerson = seesPeople && view.group !== 'assignee';
  return (
    <section aria-label={group.title}>
      <header>
        <GroupMark group={group} />
        <h2>{group.title}</h2>
        <span>{data.ready && format.number(data.total)}</span>
      </header>
      <TaskGroupBody title={group.title} empty={group.empty} group={data}>
        <TableContainer label={`${group.title} tasks`}>
          <Table className="task-table">
            <TableCaption className="sr-only">{group.title}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Task</TableHead>
                <TableHead data-wide data-size="record">
                  Record
                </TableHead>
                <TableHead data-due>Due</TableHead>
                {showStatus && (
                  <TableHead data-wide data-size="status">
                    Status
                  </TableHead>
                )}
                {showPerson && (
                  <TableHead data-wide data-size="person">
                    Assignee
                  </TableHead>
                )}
                {canMove && (
                  <TableHead data-size="move">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.tasks.map((task) => (
                <TableRow key={task.id}>
                  <TableCell>
                    <div className="task-row-title">
                      <TaskCheck task={task} />
                      <div>
                        <TaskTitle task={task} />{' '}
                        <TaskPriorityBadge task={task} />
                        <div data-narrow>
                          <TaskRecord task={task} />
                        </div>
                        <div data-phone>
                          <TaskDue task={task} />
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell data-wide>
                    <TaskRecord task={task} />
                  </TableCell>
                  <TableCell data-due>
                    <TaskDue task={task} />
                  </TableCell>
                  {showStatus && (
                    <TableCell data-wide>
                      {task.status && TASK_STATUS_LABELS[task.status]}
                    </TableCell>
                  )}
                  {showPerson && (
                    <TableCell data-wide>
                      {task.assignee?.name ?? 'Unassigned'}
                    </TableCell>
                  )}
                  {canMove && (
                    <TableCell data-align="end">
                      <TaskMove task={task} group={group} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </TaskGroupBody>
    </section>
  );
}

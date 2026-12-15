import { ArrowRightLeft } from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuTrigger,
} from '@crm/ui';
import type { ActivityView } from '@crm/contracts';
import { amountFormat } from '../dashboard/dashboard-format';
import { recordKinds } from '../directory/record-kinds';
import { DirectoryRecordLink } from '../directory/record-link';
import { dueText, dueTone } from './task-format';
import type { TaskGroup } from './task-groups';
import { taskButtonId } from './use-task-actions';
import { useTaskBoard } from './use-task-board';

type Props = { task: ActivityView };

export function TaskCheck({ task }: Props) {
  const { canWrite, change, pending } = useTaskBoard();
  const done = task.status === 'DONE';
  if (!canWrite) return null;
  return (
    <Checkbox
      checked={done}
      disabled={pending[task.id]?.saving}
      aria-label={`${done ? 'Reopen' : 'Complete'} ${task.title}`}
      onCheckedChange={() =>
        done
          ? change(task, { completed: false }, 'Task reopened')
          : change(task, { status: 'DONE' }, 'Task completed')
      }
    />
  );
}

export function TaskTitle({ task }: Props) {
  const { openTask } = useTaskBoard();
  return (
    <button
      type="button"
      id={taskButtonId(task.id)}
      className="task-title"
      data-done={task.status === 'DONE'}
      onClick={() => openTask(task.id)}
    >
      {task.title}
    </button>
  );
}

/** The record the task is about, and what a deal is worth. */
export function TaskRecord({ task }: Props) {
  const { format } = useTaskBoard();
  const { kind, deal } = task.record;
  const Icon = recordKinds[kind].icon;
  return (
    <span className="task-record">
      <Icon size={14} aria-hidden="true" />
      <span>
        <span className="sr-only">{recordKinds[kind].title}: </span>
        <DirectoryRecordLink record={task.record} />
        {deal?.amount && (
          <strong>
            {' · '}
            {amountFormat(format.locale, deal.currency).full(deal.amount)}
          </strong>
        )}
      </span>
    </span>
  );
}

export function TaskDue({ task }: Props) {
  const { today, format } = useTaskBoard();
  const text = dueText(task, today, format.locale);
  return text ? (
    <Badge tone={dueTone(task, today)}>
      <span className="sr-only">Due </span>
      <time dateTime={task.dueDate!}>{text}</time>
    </Badge>
  ) : null;
}

export const TaskPriorityBadge = ({ task }: Props) =>
  task.priority === 'HIGH' && task.status !== 'DONE' ? (
    <Badge tone="accent">High priority</Badge>
  ) : null;

/** Every move that dragging can make, for keyboards and touch. */
export function TaskMove({ task, group }: Props & { group: TaskGroup }) {
  const { canMove, groups, change, pending } = useTaskBoard();
  const targets = groups.filter(({ key, patch }) => patch && key !== group.key);
  if (!canMove || !targets.length) return null;
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          className="task-move"
          disabled={pending[task.id]?.saving}
          aria-label={`Move ${task.title}`}
          title="Move"
        >
          <ArrowRightLeft size={14} aria-hidden="true" />
          <span>Move</span>
        </Button>
      </MenuTrigger>
      <MenuContent align="end">
        <MenuLabel>Move to</MenuLabel>
        {targets.map(({ key, title, patch }) => (
          <MenuItem
            key={key}
            onSelect={() => change(task, patch!, `Moved to ${title}`)}
          >
            {title}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

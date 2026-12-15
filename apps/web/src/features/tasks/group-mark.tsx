import {
  CalendarClock,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleDot,
  CirclePause,
  type LucideIcon,
} from 'lucide-react';
import { Avatar } from '@crm/ui';
import type { TaskGroup } from './task-groups';

const marks: Record<string, [LucideIcon, string]> = {
  TODO: [Circle, 'muted'],
  IN_PROGRESS: [CircleDot, 'accent'],
  WAITING: [CirclePause, 'warning'],
  DONE: [CircleCheck, 'success'],
  overdue: [CircleAlert, 'error'],
  today: [CalendarDays, 'accent'],
  next7: [CalendarRange, 'muted'],
  later: [CalendarClock, 'muted'],
  none: [CalendarOff, 'muted'],
  unassigned: [Circle, 'muted'],
};

/** Decorative: the group's title always follows it. */
export function GroupMark({ group }: { group: TaskGroup }) {
  const mark = marks[group.key];
  if (!mark) return <Avatar name={group.person ?? group.title} size="sm" />;
  const [Icon, tone] = mark;
  return (
    <Icon size={16} className="task-mark" data-tone={tone} aria-hidden="true" />
  );
}

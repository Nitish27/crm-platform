import { z } from 'zod';
import type { PermissionKey } from '@crm/contracts';

const fields = {
  layout: z.enum(['board', 'list']),
  scope: z.enum(['mine', 'all']),
  group: z.enum(['status', 'due', 'assignee']),
  show: z.enum(['overdue', 'today', 'high']),
  /** The task whose panel is open. */
  task: z.uuid(),
};
type Fields = { [Key in keyof typeof fields]: z.infer<(typeof fields)[Key]> };
export type TaskSearch = Partial<Fields>;
export type TaskGroupBy = Fields['group'];
export type TaskView = Pick<Fields, 'layout' | 'scope' | 'group'> & {
  show?: Fields['show'];
};

/** Reads the address and leaves out anything this page does not understand. */
export function parseTaskSearch(search: Record<string, unknown>): TaskSearch {
  return Object.fromEntries(
    Object.entries(fields).flatMap(([name, schema]) => {
      const value = schema.safeParse(search[name]);
      return value.success ? [[name, value.data]] : [];
    }),
  );
}

export function resolveTaskView(
  { layout = 'board', scope = 'mine', group = 'status', show }: TaskSearch,
  permissions: PermissionKey[],
): TaskView {
  const byPerson = scope === 'all' && permissions.includes('members.read');
  return {
    layout,
    scope,
    group: group === 'assignee' && !byPerson ? 'status' : group,
    ...(show ? { show } : {}),
  };
}

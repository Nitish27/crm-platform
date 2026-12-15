import {
  BriefcaseBusiness,
  ContactRound,
  Kanban,
  ListTodo,
  UserRoundSearch,
} from 'lucide-react';
import type { PermissionKey } from '@crm/contracts';
import type { CollaborationContext } from '../collaboration/collaboration-access';

/** Focus returns here after a record is created from anywhere in the app. */
export const NEW_MENU_ID = 'new-record-menu';

const records = [
  {
    kind: 'contact',
    title: 'Contact',
    shortcut: 'c',
    icon: ContactRound,
    grants: ['contacts.create'],
  },
  {
    kind: 'company',
    title: 'Company',
    shortcut: 'o',
    icon: BriefcaseBusiness,
    grants: ['companies.create'],
  },
  {
    kind: 'lead',
    title: 'Lead',
    shortcut: 'l',
    icon: UserRoundSearch,
    grants: ['leads.create'],
  },
  {
    kind: 'deal',
    title: 'Deal',
    shortcut: 'd',
    icon: Kanban,
    grants: ['deals.create', 'pipelines.read'],
  },
  {
    kind: 'task',
    title: 'Task',
    shortcut: 't',
    icon: ListTodo,
    // A task belongs to a record, which is found through the directory.
    grants: ['activities.write', 'directory.read'],
  },
] as const satisfies readonly {
  kind: string;
  title: string;
  shortcut: string;
  icon: typeof Kanban;
  grants: readonly PermissionKey[];
}[];

export const creatableRecords = (context: CollaborationContext) =>
  records.filter(({ grants }) =>
    grants.every((grant) => context.access.permissions.includes(grant)),
  );

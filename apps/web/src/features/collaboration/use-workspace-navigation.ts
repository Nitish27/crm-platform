import type { LucideIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Blocks,
  BriefcaseBusiness,
  ChartColumn,
  ChartNoAxesCombined,
  ContactRound,
  House,
  Kanban,
  LayoutGrid,
  ListTodo,
  Palette,
  Plug,
  Rows3,
  Settings,
  Sparkles,
  UserRoundSearch,
  Workflow,
} from 'lucide-react';
import type { PermissionKey } from '@crm/contracts';
import { assistantAccessOptions } from '../assistant/assistant-api';
import { authSessionOptions } from '../auth/api';
import type { CollaborationContext } from './collaboration-access';
import {
  noWorkspaceContext,
  useWorkspaceContext,
} from './use-workspace-context';

const pages = {
  overview: { to: '/', title: 'Overview', icon: LayoutGrid },
  appearance: {
    to: '/settings/appearance',
    title: 'Appearance',
    icon: Palette,
  },
  kit: { to: '/design-system', title: 'Interface kit', icon: Blocks },
  home: { to: '/workspace', title: 'Home', icon: House },
  tasks: { to: '/tasks', title: 'Tasks', icon: ListTodo },
  activity: { to: '/activities', title: 'Activity', icon: Activity },
  leads: { to: '/leads', title: 'Leads', icon: UserRoundSearch },
  contacts: { to: '/contacts', title: 'Contacts', icon: ContactRound },
  companies: { to: '/companies', title: 'Companies', icon: BriefcaseBusiness },
  deals: { to: '/deals', title: 'Deals', icon: Kanban },
  records: { to: '/directory', title: 'All records', icon: Rows3 },
  sales: { to: '/sales', title: 'Sales', icon: ChartNoAxesCombined },
  reports: { to: '/reports', title: 'Reports', icon: ChartColumn },
  assistant: { to: '/assistant', title: 'Assistant', icon: Sparkles },
  workflows: { to: '/workflows', title: 'Workflows', icon: Workflow },
  integrations: { to: '/integrations', title: 'Integrations', icon: Plug },
  settings: { to: '/settings/workspace', title: 'Settings', icon: Settings },
  account: { to: '/settings/profile', title: 'Settings', icon: Settings },
} as const satisfies Record<
  string,
  { to: string; title: string; icon: LucideIcon }
>;
type Page = keyof typeof pages;
export type NavigationItem = (typeof pages)[Page];

const groups: { title?: string; items: [Page, PermissionKey[]][] }[] = [
  {
    items: [
      ['home', ['organization.read']],
      ['tasks', ['activities.read']],
      ['activity', ['activities.read']],
    ],
  },
  {
    title: 'Records',
    items: [
      ['leads', ['leads.read']],
      ['contacts', ['contacts.read']],
      ['companies', ['companies.read']],
      ['deals', ['deals.read', 'pipelines.read']],
      ['records', ['directory.read']],
    ],
  },
  {
    title: 'Insights',
    items: [
      ['sales', ['sales.read', 'deals.read', 'pipelines.read']],
      ['reports', ['reports.read']],
      ['assistant', ['directory.read']],
    ],
  },
  {
    title: 'Automation',
    items: [
      ['workflows', ['workflows.read']],
      ['integrations', ['integrations.read']],
    ],
  },
];

function workspaceGroups(context: CollaborationContext, assistant: boolean) {
  const { permissions } = context.access;
  return groups
    .map(({ title, items }) => ({
      title,
      items: items
        .filter(
          ([page, grants]) =>
            grants.every((grant) => permissions.includes(grant)) &&
            (page !== 'assistant' || assistant),
        )
        .map(([page]): NavigationItem => pages[page]),
    }))
    .filter(({ items }) => items.length);
}

/** Primary destinations for the current account, workspace and grants. */
export function useWorkspaceNavigation() {
  const auth = useQuery(authSessionOptions);
  const context = useWorkspaceContext();
  const assistant = useQuery({
    ...assistantAccessOptions(context ?? noWorkspaceContext),
    enabled: Boolean(context?.access.permissions.includes('directory.read')),
  });
  const signedIn = Boolean(auth.data?.user);
  const kit: NavigationItem[] = import.meta.env.DEV ? [pages.kit] : [];
  if (!signedIn)
    return {
      signedIn,
      context: null,
      groups: [
        { title: undefined, items: [pages.overview, pages.appearance, ...kit] },
      ],
      settings: null,
    };
  return {
    signedIn,
    context,
    groups: context
      ? workspaceGroups(context, Boolean(assistant.data?.available))
      : [{ title: undefined, items: [pages.home] }],
    settings: context?.access.permissions.includes('organization.read')
      ? pages.settings
      : pages.account,
  };
}

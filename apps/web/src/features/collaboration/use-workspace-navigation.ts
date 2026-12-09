import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  ServerCog,
  ContactRound,
  ListTodo,
  Search,
  Activity,
  ChartNoAxesCombined,
  Workflow,
  ChartColumn,
  Plug,
  CreditCard,
  UserRoundSearch,
  Kanban,
  ListOrdered,
  BriefcaseBusiness,
  LayoutGrid,
  Network,
  ShieldCheck,
  Settings2,
  History,
  UsersRound,
} from 'lucide-react';
import { navigationItems } from '../../app/navigation';
import { authSessionOptions } from '../auth/api';
import { usePlatformRole } from '../platform/platform-api';
import { useWorkspacePermissions } from './queries';

export function useWorkspaceNavigation() {
  const auth = useQuery(authSessionOptions);
  const access = useWorkspacePermissions();
  const platform = usePlatformRole();
  const account = auth.data?.user
    ? [
        {
          to: '/workspace' as const,
          title: 'Workspace home',
          command: 'Go to workspace home',
          icon: Building2,
        },
        {
          to: '/workspaces' as const,
          title: 'Workspaces',
          command: 'View all workspaces',
          icon: LayoutGrid,
        },
      ]
    : [];
  const workspace = [
    {
      permission: 'reports.read' as const,
      to: '/reports' as const,
      title: 'Reports',
      command: 'Go to reports',
      icon: ChartColumn,
    },
    {
      permission: 'integrations.read' as const,
      to: '/integrations' as const,
      title: 'Integrations',
      command: 'Go to integrations',
      icon: Plug,
    },
    {
      permission: 'directory.read' as const,
      to: '/directory' as const,
      title: 'Directory',
      command: 'Search CRM directory',
      icon: Search,
    },
    {
      permission: 'activities.read' as const,
      to: '/tasks' as const,
      title: 'My Tasks',
      command: 'Go to my tasks',
      icon: ListTodo,
    },
    {
      permission: 'activities.read' as const,
      to: '/activities' as const,
      title: 'Activities',
      command: 'Go to activities',
      icon: Activity,
    },
    {
      permission: 'workflows.read' as const,
      to: '/workflows' as const,
      title: 'Workflows',
      command: 'Go to workflows',
      icon: Workflow,
    },
    {
      permission: 'sales.read' as const,
      to: '/sales' as const,
      title: 'Sales',
      command: 'Go to sales dashboard',
      icon: ChartNoAxesCombined,
    },
    {
      permission: 'deals.read' as const,
      to: '/deals' as const,
      title: 'Deals',
      command: 'Go to deals',
      icon: Kanban,
    },
    {
      permission: 'pipelines.read' as const,
      to: '/pipelines' as const,
      title: 'Pipelines',
      command: 'Go to pipelines',
      icon: ListOrdered,
    },
    {
      permission: 'leads.read' as const,
      to: '/leads' as const,
      title: 'Leads',
      command: 'Go to leads',
      icon: UserRoundSearch,
    },
    {
      permission: 'contacts.read' as const,
      to: '/contacts' as const,
      title: 'Contacts',
      command: 'Go to contacts',
      icon: ContactRound,
    },
    {
      permission: 'companies.read' as const,
      to: '/companies' as const,
      title: 'Companies',
      command: 'Go to companies',
      icon: BriefcaseBusiness,
    },
    {
      permission: 'organization.read' as const,
      to: '/settings/workspace' as const,
      title: 'General',
      command: 'Go to workspace settings',
      icon: Settings2,
    },
    {
      permission: 'billing.read' as const,
      to: '/settings/billing' as const,
      title: 'Billing',
      command: 'Go to billing',
      icon: CreditCard,
    },
    {
      permission: 'audit.read' as const,
      to: '/settings/audit' as const,
      title: 'Audit history',
      command: 'Go to audit history',
      icon: History,
    },
    {
      permission: 'members.read' as const,
      to: '/members' as const,
      title: 'Members',
      command: 'Go to members',
      icon: UsersRound,
    },
    {
      permission: 'teams.read' as const,
      to: '/teams' as const,
      title: 'Teams',
      command: 'Go to teams',
      icon: Network,
    },
    {
      permission: 'roles.read' as const,
      to: '/roles' as const,
      title: 'Roles',
      command: 'Go to roles',
      icon: ShieldCheck,
    },
  ].filter(
    (item) =>
      access.permissions.includes(item.permission) &&
      (item.to !== '/deals' || access.permissions.includes('pipelines.read')) &&
      (item.to !== '/sales' ||
        (access.permissions.includes('deals.read') &&
          access.permissions.includes('pipelines.read'))),
  );
  const administration =
    platform.isSuccess && platform.data.role
      ? [
          {
            to: '/platform' as const,
            title: 'Platform administration',
            command: 'Go to platform administration',
            icon: ServerCog,
          },
        ]
      : [];
  return [...account, ...administration, ...workspace, ...navigationItems];
}

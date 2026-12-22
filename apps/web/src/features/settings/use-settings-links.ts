import { useQuery } from '@tanstack/react-query';
import {
  CreditCard,
  Globe2,
  History,
  KeyRound,
  ListOrdered,
  Network,
  Palette,
  PlugZap,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  UserRoundSearch,
  UsersRound,
} from 'lucide-react';
import { authSessionOptions } from '../auth/api';
import { useWorkspacePermissions } from '../collaboration/queries';

const personal = [
  { to: '/settings/profile', title: 'Profile', icon: UserRound },
  { to: '/settings/preferences', title: 'Preferences', icon: Globe2 },
  { to: '/settings/appearance', title: 'Appearance', icon: Palette },
  { to: '/settings/security', title: 'Security', icon: KeyRound },
  { to: '/settings/activity', title: 'My activity', icon: History },
] as const;
const workspace = [
  {
    to: '/settings/workspace',
    title: 'General',
    icon: Settings2,
    permission: 'organization.read',
  },
  {
    to: '/members',
    title: 'Members & invitations',
    icon: UsersRound,
    permission: 'members.read',
  },
  { to: '/teams', title: 'Teams', icon: Network, permission: 'teams.read' },
  { to: '/roles', title: 'Roles', icon: ShieldCheck, permission: 'roles.read' },
  {
    to: '/pipelines',
    title: 'Pipelines',
    icon: ListOrdered,
    permission: 'pipelines.read',
  },
  {
    to: '/settings/leads',
    title: 'Leads',
    icon: UserRoundSearch,
    permission: 'leads.read',
  },
  {
    to: '/settings/billing',
    title: 'Billing',
    icon: CreditCard,
    permission: 'billing.read',
  },
  {
    to: '/settings/mcp',
    title: 'MCP integrations',
    icon: PlugZap,
    permission: 'roles.manage',
  },
  {
    to: '/settings/audit',
    title: 'Audit history',
    icon: SlidersHorizontal,
    permission: 'audit.read',
  },
] as const;

/** Settings pages this account can open, grouped the way Settings shows them. */
export function useSettingsGroups() {
  const auth = useQuery(authSessionOptions);
  const access = useWorkspacePermissions();
  return {
    personal: auth.data?.user ? personal : [],
    workspace: workspace.filter((item) =>
      access.permissions.includes(item.permission),
    ),
  };
}
export function useSettingsLinks() {
  const groups = useSettingsGroups();
  return [...groups.workspace, ...groups.personal];
}

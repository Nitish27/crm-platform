import { Blocks, LayoutGrid, Palette } from 'lucide-react';

export const navigationItems = [
  {
    to: '/' as const,
    title: 'Overview',
    command: 'Go to overview',
    icon: LayoutGrid,
  },
  {
    to: '/settings/appearance' as const,
    title: 'Appearance',
    command: 'Go to appearance',
    icon: Palette,
  },
  {
    to: '/design-system' as const,
    title: 'Interface kit',
    command: 'Go to interface kit',
    icon: Blocks,
  },
];

export function getPageTitle(pathname: string) {
  if (pathname.startsWith('/workflows/') && pathname !== '/workflows/new')
    return 'Workflow';
  if (pathname.startsWith('/platform/workspaces/')) return 'Platform workspace';
  if (pathname.startsWith('/teams/')) return 'Team details';
  if (pathname.startsWith('/companies/')) return 'Company details';
  if (pathname.startsWith('/deals/')) return 'Deal details';
  if (pathname.startsWith('/leads/')) return 'Lead details';
  if (pathname.startsWith('/contacts/')) return 'Contact details';
  const accountTitles: Record<string, string> = {
    '/sign-in': 'Sign in',
    '/sign-up': 'Create account',
    '/verify-email': 'Verify email',
    '/forgot-password': 'Forgot password',
    '/reset-password': 'Reset password',
    '/settings/security': 'Account security',
    '/settings/profile': 'Profile',
    '/settings/preferences': 'Preferences',
    '/settings/workspace': 'General',
    '/settings/billing': 'Billing',
    '/settings/activity': 'My activity',
    '/settings/audit': 'Audit history',
    '/workspace': 'Workspace home',
    '/platform': 'Platform administration',
    '/workspaces': 'All workspaces',
    '/workspaces/new': 'New workspace',
    '/onboarding': 'Create workspace',
    '/members': 'Members',
    '/contacts': 'Contacts',
    '/leads': 'Leads',
    '/deals': 'Deals',
    '/sales': 'Sales',
    '/workflows': 'Workflows',
    '/reports': 'Reports',
    '/integrations': 'Integrations',
    '/workflows/new': 'New workflow',
    '/directory': 'Directory',
    '/assistant': 'CRM assistant',
    '/activities': 'Activities',
    '/tasks': 'My Tasks',
    '/pipelines': 'Pipelines',
    '/companies': 'Companies',
    '/teams': 'Teams',
    '/roles': 'Roles',
    '/accept-invitation': 'Accept invitation',
  };
  return (
    accountTitles[pathname] ??
    navigationItems.find((item) => item.to === pathname)?.title ??
    'Page not found'
  );
}

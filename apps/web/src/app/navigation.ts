/** Pages that live inside Settings but keep their own addresses. */
const settingsPaths = [
  '/settings',
  '/members',
  '/teams',
  '/roles',
  '/pipelines',
];

export const inSection = (pathname: string, section: string) =>
  pathname === section || pathname.startsWith(section + '/');
export const isSettingsPath = (pathname: string) =>
  settingsPaths.some((path) => inSection(pathname, path));

export function getPageTitle(pathname: string) {
  if (pathname.startsWith('/workflows/') && pathname !== '/workflows/new')
    return 'Workflow';
  if (pathname.startsWith('/platform/workspaces/')) return 'Platform workspace';
  if (pathname.startsWith('/teams/')) return 'Team details';
  if (pathname.startsWith('/companies/')) return 'Company details';
  if (pathname.startsWith('/deals/')) return 'Deal details';
  if (pathname.startsWith('/leads/')) return 'Lead details';
  if (pathname.startsWith('/contacts/')) return 'Contact details';
  const titles: Record<string, string> = {
    '/': 'Overview',
    '/design-system': 'Interface kit',
    '/settings/appearance': 'Appearance',
    '/settings/mcp': 'MCP integrations',
    '/sign-in': 'Sign in',
    '/sign-up': 'Create account',
    '/verify-email': 'Verify email',
    '/forgot-password': 'Forgot password',
    '/reset-password': 'Reset password',
    '/settings/security': 'Account security',
    '/settings/profile': 'Profile',
    '/settings/preferences': 'Preferences',
    '/settings/workspace': 'General',
    '/settings/leads': 'Lead settings',
    '/settings/billing': 'Billing',
    '/settings/activity': 'My activity',
    '/settings/audit': 'Audit history',
    '/workspace': 'Home',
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
    '/directory': 'All records',
    '/assistant': 'CRM assistant',
    '/activities': 'Activity',
    '/tasks': 'Tasks',
    '/pipelines': 'Pipelines',
    '/companies': 'Companies',
    '/teams': 'Teams',
    '/roles': 'Roles',
    '/accept-invitation': 'Accept invitation',
  };
  return titles[pathname] ?? 'Page not found';
}

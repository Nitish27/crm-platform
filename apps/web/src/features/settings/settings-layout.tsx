import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { authSessionOptions } from '../auth/api';
import { useWorkspacePermissions } from '../collaboration/queries';

export function SettingsLayout({ children }: { children: ReactNode }) {
  const auth = useQuery(authSessionOptions);
  const access = useWorkspacePermissions();
  const personal = [
    { to: '/settings/profile' as const, title: 'Profile' },
    { to: '/settings/preferences' as const, title: 'Preferences' },
    { to: '/settings/appearance' as const, title: 'Appearance' },
    { to: '/settings/security' as const, title: 'Security' },
    { to: '/settings/activity' as const, title: 'My activity' },
  ];
  const workspace = [
    {
      to: '/settings/workspace' as const,
      title: 'General',
      permission: 'organization.read' as const,
    },
    {
      to: '/members' as const,
      title: 'Members & invitations',
      permission: 'members.read' as const,
    },
    {
      to: '/teams' as const,
      title: 'Teams',
      permission: 'teams.read' as const,
    },
    {
      to: '/roles' as const,
      title: 'Roles',
      permission: 'roles.read' as const,
    },
    {
      to: '/settings/billing' as const,
      title: 'Billing',
      permission: 'billing.read' as const,
    },
    {
      to: '/settings/mcp' as const,
      title: 'MCP integrations',
      permission: 'roles.manage' as const,
    },
    {
      to: '/settings/audit' as const,
      title: 'Audit history',
      permission: 'audit.read' as const,
    },
  ].filter((item) => access.permissions.includes(item.permission));
  return (
    <div className="settings-layout">
      {auth.data?.user && (
        <nav className="settings-nav" aria-label="Settings">
          <p>PERSONAL</p>
          {personal.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeProps={{ 'aria-current': 'page' }}
            >
              {item.title}
            </Link>
          ))}
          {workspace.length > 0 && (
            <>
              <p>WORKSPACE</p>
              {workspace.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  activeProps={{ 'aria-current': 'page' }}
                >
                  {item.title}
                </Link>
              ))}
            </>
          )}
        </nav>
      )}
      <div className="settings-content">{children}</div>
    </div>
  );
}

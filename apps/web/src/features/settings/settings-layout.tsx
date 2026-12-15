import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useSettingsGroups } from './use-settings-links';

export function SettingsLayout({ children }: { children: ReactNode }) {
  const { personal, workspace } = useSettingsGroups();
  const groups = [
    { title: 'Personal', links: personal },
    { title: 'Workspace', links: workspace },
  ].filter(({ links }) => links.length);
  return (
    <div className="settings-layout">
      {groups.length > 0 && (
        <nav className="settings-nav" aria-label="Settings">
          {groups.map(({ title, links }) => (
            <div key={title}>
              <p>{title}</p>
              {links.map(({ to, title }) => (
                <Link key={to} to={to} activeProps={{ 'aria-current': 'page' }}>
                  {title}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      )}
      <div className="settings-content">{children}</div>
    </div>
  );
}

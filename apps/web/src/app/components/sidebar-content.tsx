import { Link, useLocation } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Tooltip } from '@crm/ui';
import type { CollaborationContext } from '../../features/collaboration/collaboration-access';
import {
  useWorkspaceNavigation,
  type NavigationItem,
} from '../../features/collaboration/use-workspace-navigation';
import { todayOptions } from '../../features/dashboard/today-api';
import { WorkspaceSwitcher } from '../../features/organizations/workspace-switcher';
import { inSection, isSettingsPath } from '../navigation';

function TaskCount({ context }: { context: CollaborationContext }) {
  const { data } = useQuery(todayOptions(context));
  const due = data?.tasks ? data.tasks.overdueCount + data.tasks.todayCount : 0;
  return due > 0 ? (
    <span className="shell-nav-count">
      {due > 99 ? '99+' : due}
      <span className="sr-only"> due</span>
    </span>
  ) : null;
}

export function SidebarContent({
  collapsed = false,
  onNavigate,
  navId = 'desktop-navigation',
  switcher = true,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
  navId?: string;
  /** Small screens already show the workspace switcher in the top bar. */
  switcher?: boolean;
}) {
  const { signedIn, context, groups, settings } = useWorkspaceNavigation();
  const pathname = useLocation({ select: (location) => location.pathname });
  const link = (item: NavigationItem) => {
    const { to, title, icon: Icon } = item;
    const active =
      item === settings
        ? isSettingsPath(pathname)
        : to === '/'
          ? pathname === to
          : inSection(pathname, to);
    const content = (
      <Link
        to={to}
        key={to}
        className={active ? 'shell-nav-link is-active' : 'shell-nav-link'}
        // The router marks exact matches itself; this also covers record pages.
        activeProps={{}}
        aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? title : undefined}
        onClick={() => onNavigate?.()}
      >
        <Icon size={17} aria-hidden="true" />
        <span className="shell-nav-label">{title}</span>
        {to === '/tasks' && context && !collapsed && (
          <TaskCount context={context} />
        )}
      </Link>
    );
    return collapsed ? (
      <Tooltip key={to} label={title}>
        {content}
      </Tooltip>
    ) : (
      content
    );
  };
  return (
    <>
      {signedIn ? (
        switcher && <WorkspaceSwitcher compact={collapsed} />
      ) : (
        <Link
          className="shell-brand"
          to="/"
          aria-label="CRM Platform overview"
          onClick={() => onNavigate?.()}
        >
          <img src="/favicon.svg" alt="" width="28" height="28" />
          <span className="shell-brand-name">
            crm<span>platform</span>
          </span>
        </Link>
      )}
      <nav id={navId} aria-label="Main" className="shell-navigation">
        {groups.map(({ title, items }) => (
          <div
            key={title ?? 'main'}
            className="shell-nav-group"
            {...(title ? { role: 'group', 'aria-label': title } : {})}
          >
            {title && (
              <p className="shell-section-label" aria-hidden="true">
                {title}
              </p>
            )}
            {items.map(link)}
          </div>
        ))}
        {settings && (
          <div className="shell-nav-group shell-nav-settings">
            {link(settings)}
          </div>
        )}
      </nav>
    </>
  );
}

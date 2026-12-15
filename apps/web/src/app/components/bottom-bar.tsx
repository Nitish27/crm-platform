import { Link, useLocation } from '@tanstack/react-router';
import { House, Kanban, ListTodo, Menu, Search } from 'lucide-react';
import type { PermissionKey } from '@crm/contracts';
import { useWorkspaceContext } from '../../features/collaboration/use-workspace-context';
import { inSection } from '../navigation';
import { useShellStore } from '../stores/shell-store';
import { MobileNavigation } from './mobile-navigation';

/** The four most used destinations and search, within thumb reach on phones. */
export function BottomBar() {
  const context = useWorkspaceContext();
  const pathname = useLocation({ select: (location) => location.pathname });
  const can = (...grants: PermissionKey[]) =>
    grants.every((grant) => context?.access.permissions.includes(grant));
  const link = (
    to: '/workspace' | '/tasks' | '/deals',
    title: string,
    Icon: typeof House,
  ) => (
    <Link
      to={to}
      activeProps={{}}
      aria-current={inSection(pathname, to) ? 'page' : undefined}
    >
      <Icon size={20} aria-hidden="true" />
      {title}
    </Link>
  );
  return (
    <nav className="shell-bottom-bar" aria-label="Shortcuts">
      {link('/workspace', 'Home', House)}
      {can('activities.read') && link('/tasks', 'Tasks', ListTodo)}
      <button
        type="button"
        // Pages have their own "Search" buttons, so this one says what it covers.
        aria-label="Search everything"
        onClick={() => useShellStore.getState().setCommandOpen(true)}
      >
        <Search size={20} aria-hidden="true" />
        Search
      </button>
      {can('deals.read', 'pipelines.read') && link('/deals', 'Deals', Kanban)}
      <MobileNavigation>
        <button type="button">
          <Menu size={20} aria-hidden="true" />
          More
        </button>
      </MobileNavigation>
    </nav>
  );
}

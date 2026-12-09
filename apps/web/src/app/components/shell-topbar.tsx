import { useLocation } from '@tanstack/react-router';
import { Button } from '@crm/ui';
import { ChevronRight, Search } from 'lucide-react';
import { useShellStore } from '../stores/shell-store';
import { getPageTitle } from '../navigation';
import { MobileNavigation } from './mobile-navigation';
import { ThemeMenu } from './theme-menu';
import { AccountMenu } from './account-menu';
import { WorkspaceSwitcher } from '../../features/organizations/workspace-switcher';
import { NotificationCenter } from '../../features/notifications/notification-center';

export function ShellTopbar() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const isApple = /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <header className="shell-topbar">
      <div className="shell-location">
        <MobileNavigation />
        <nav aria-label="Breadcrumb">
          <WorkspaceSwitcher />
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page">{getPageTitle(pathname)}</span>
        </nav>
      </div>
      <div className="shell-tools">
        <Button
          variant="secondary"
          className="command-trigger"
          data-command-trigger
          aria-label="Open command menu"
          onClick={() => useShellStore.getState().setCommandOpen(true)}
        >
          <Search size={16} aria-hidden="true" />
          <span className="command-trigger-label">Command menu</span>
          <kbd aria-hidden="true">{isApple ? '⌘ K' : 'Ctrl K'}</kbd>
        </Button>
        <ThemeMenu />
        <NotificationCenter />
        <AccountMenu />
      </div>
    </header>
  );
}

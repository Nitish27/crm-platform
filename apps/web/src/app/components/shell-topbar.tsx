import { useQuery } from '@tanstack/react-query';
import { Button } from '@crm/ui';
import { Menu, Search } from 'lucide-react';
import { authSessionOptions } from '../../features/auth/api';
import { NotificationCenter } from '../../features/notifications/notification-center';
import { WorkspaceSwitcher } from '../../features/organizations/workspace-switcher';
import { useShellStore } from '../stores/shell-store';
import { AccountMenu } from './account-menu';
import { MobileNavigation } from './mobile-navigation';
import { NewMenu } from './new-menu';
import { ThemeMenu } from './theme-menu';

const isApple = /Mac|iPhone|iPad/.test(navigator.platform);

export function ShellTopbar() {
  const auth = useQuery(authSessionOptions);
  const signedIn = Boolean(auth.data?.user);
  return (
    <header className="shell-topbar">
      {signedIn ? (
        <div className="shell-topbar-workspace">
          <WorkspaceSwitcher />
        </div>
      ) : (
        <MobileNavigation>
          <Button
            variant="ghost"
            size="icon"
            className="mobile-navigation-trigger"
            aria-label="Open navigation"
          >
            <Menu size={20} aria-hidden="true" />
          </Button>
        </MobileNavigation>
      )}
      <Button
        variant="secondary"
        className="command-trigger"
        data-command-trigger
        data-signed-in={signedIn}
        aria-keyshortcuts={isApple ? 'Meta+K' : 'Control+K'}
        onClick={() => useShellStore.getState().setCommandOpen(true)}
      >
        <Search size={16} aria-hidden="true" />
        <span className="command-trigger-label">
          {signedIn ? 'Search people, companies, deals' : 'Search pages'}
        </span>
        <kbd aria-hidden="true">{isApple ? '⌘K' : 'Ctrl K'}</kbd>
      </Button>
      <div className="shell-tools">
        {signedIn && <NewMenu />}
        {!signedIn && !auth.isPending && <ThemeMenu />}
        <NotificationCenter />
        <AccountMenu />
      </div>
    </header>
  );
}

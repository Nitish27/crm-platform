import { lazy, Suspense, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Outlet } from '@tanstack/react-router';
import { authSessionOptions } from '../../features/auth/api';
import { useDraftContext } from '../../features/collaboration/use-workspace-context';
import { BottomBar } from '../components/bottom-bar';
import { DesktopSidebar } from '../components/desktop-sidebar';
import { ShellTopbar } from '../components/shell-topbar';
import { RouteEffects } from '../components/route-effects';
import { CommandLoading } from '../components/command-loading';
import { useShellStore } from '../stores/shell-store';

const CommandPalette = lazy(() =>
  import('../components/command-palette').then((module) => ({
    default: module.CommandPalette,
  })),
);

const QuickCreate = lazy(() =>
  import('../../features/crm/quick-create').then((module) => ({
    default: module.QuickCreate,
  })),
);

export function AppShell() {
  const auth = useQuery(authSessionOptions);
  const signedIn = Boolean(auth.data?.user);
  const context = useDraftContext();
  const creating = useShellStore((state) => state.creating);
  const commandOpen = useShellStore((state) => state.commandOpen);
  const workspace = context?.organizationId;
  // A form started in one workspace must not reopen after leaving it.
  useEffect(() => () => useShellStore.getState().stopCreating(), [workspace]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.isComposing &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        const state = useShellStore.getState();
        state.setCommandOpen(!state.commandOpen);
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  return (
    <div className="shell-frame" data-signed-in={signedIn}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <DesktopSidebar />
      <div className="shell-main">
        <ShellTopbar />
        <main id="main" className="shell-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      {signedIn && <BottomBar />}
      <RouteEffects />
      {creating && context && (
        <Suspense fallback={null}>
          <QuickCreate
            key={`${context.organizationId}:${creating.kind}`}
            context={context}
            draft={creating}
            close={() => useShellStore.getState().stopCreating()}
          />
        </Suspense>
      )}
      {commandOpen && (
        <Suspense fallback={<CommandLoading />}>
          <CommandPalette />
        </Suspense>
      )}
    </div>
  );
}

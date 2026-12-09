import { lazy, Suspense, useEffect } from 'react';
import { Outlet } from '@tanstack/react-router';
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

export function AppShell() {
  const commandOpen = useShellStore((state) => state.commandOpen);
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
    <div className="shell-frame">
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
      <RouteEffects />
      {commandOpen && (
        <Suspense fallback={<CommandLoading />}>
          <CommandPalette />
        </Suspense>
      )}
    </div>
  );
}

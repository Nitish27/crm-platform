import { create } from 'zustand';

type ShellState = {
  commandOpen: boolean;
  mobileOpen: boolean;
  mobileNavigationPending: boolean;
  returnFocus: HTMLElement | null;
  setCommandOpen: (open: boolean) => void;
  setMobileOpen: (open: boolean) => void;
  closeForNavigation: () => void;
};

export const useShellStore = create<ShellState>((set, get) => ({
  commandOpen: false,
  mobileOpen: false,
  mobileNavigationPending: false,
  returnFocus: null,
  setCommandOpen: (open) =>
    set({
      commandOpen: open,
      ...(open
        ? {
            mobileOpen: false,
            mobileNavigationPending: false,
            returnFocus: get().commandOpen
              ? get().returnFocus
              : document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null,
          }
        : {}),
    }),
  setMobileOpen: (open) =>
    set({
      mobileOpen: open,
      ...(open ? { mobileNavigationPending: false, commandOpen: false } : {}),
    }),
  closeForNavigation: () =>
    set({
      mobileOpen: false,
      mobileNavigationPending: true,
      commandOpen: false,
    }),
}));

export function restoreCommandFocus(event: Event) {
  event.preventDefault();
  const { commandOpen, mobileNavigationPending, returnFocus } =
    useShellStore.getState();
  // A loading dialog hands focus to the command dialog without returning to the page.
  if (commandOpen || mobileNavigationPending) return;
  const target = returnFocus?.isConnected
    ? returnFocus
    : document.querySelector<HTMLElement>('[data-command-trigger]');
  target?.focus();
}

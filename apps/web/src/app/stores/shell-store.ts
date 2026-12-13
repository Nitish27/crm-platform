import { create } from 'zustand';

export type RecordDraft = {
  kind: 'contact' | 'company' | 'lead' | 'deal' | 'task';
  /** Text already typed in search, used as the starting name. */
  name: string;
};

type ShellState = {
  commandOpen: boolean;
  mobileOpen: boolean;
  mobileNavigationPending: boolean;
  returnFocus: HTMLElement | null;
  creating: RecordDraft | null;
  setCommandOpen: (open: boolean) => void;
  setMobileOpen: (open: boolean) => void;
  closeForNavigation: () => void;
  startCreating: (draft: RecordDraft) => void;
  stopCreating: () => void;
};

export const useShellStore = create<ShellState>((set, get) => ({
  commandOpen: false,
  mobileOpen: false,
  mobileNavigationPending: false,
  returnFocus: null,
  creating: null,
  setCommandOpen: (open) =>
    set({
      commandOpen: open,
      ...(open
        ? {
            mobileOpen: false,
            mobileNavigationPending: false,
            returnFocus: get().commandOpen
              ? get().returnFocus
              : document.activeElement instanceof HTMLElement &&
                  document.activeElement !== document.body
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
  startCreating: (creating) => {
    get().closeForNavigation();
    set({ creating });
  },
  stopCreating: () => set({ creating: null }),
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

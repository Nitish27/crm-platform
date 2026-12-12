import { useEffect, type ReactNode } from 'react';
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  SheetContent,
} from '@crm/ui';
import { useShellStore } from '../stores/shell-store';
import { SidebarContent } from './sidebar-content';

/** The full navigation on small screens. `children` is the button that opens it. */
export function MobileNavigation({ children }: { children: ReactNode }) {
  const open = useShellStore((state) => state.mobileOpen);
  const setOpen = useShellStore((state) => state.setMobileOpen);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 901px)');
    const closeOnDesktop = () => {
      if (media.matches) setOpen(false);
    };
    closeOnDesktop();
    media.addEventListener('change', closeOnDesktop);
    return () => media.removeEventListener('change', closeOnDesktop);
  }, [setOpen]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <SheetContent
        onCloseAutoFocus={(event) => {
          const state = useShellStore.getState();
          if (state.mobileNavigationPending || state.commandOpen)
            event.preventDefault();
        }}
      >
        <DialogTitle className="sr-only">Workspace navigation</DialogTitle>
        <DialogDescription className="sr-only">
          Navigate between available workspace pages.
        </DialogDescription>
        <SidebarContent
          navId="mobile-navigation"
          switcher={false}
          onNavigate={() => useShellStore.getState().closeForNavigation()}
        />
      </SheetContent>
    </Dialog>
  );
}

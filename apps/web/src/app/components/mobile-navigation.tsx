import { useEffect } from 'react';
import { Menu } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  SheetContent,
} from '@crm/ui';
import { useShellStore } from '../stores/shell-store';
import { SidebarContent } from './sidebar-content';

export function MobileNavigation() {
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
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="mobile-navigation-trigger"
          aria-label="Open navigation"
        >
          <Menu size={20} aria-hidden="true" />
        </Button>
      </DialogTrigger>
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
          onNavigate={() => useShellStore.getState().closeForNavigation()}
        />
      </SheetContent>
    </Dialog>
  );
}

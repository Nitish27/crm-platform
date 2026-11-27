import { useNavigate } from '@tanstack/react-router';
import {
  Button,
  Command,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@crm/ui';
import { Laptop, Moon, Search, Sun, X } from 'lucide-react';
import { useWorkspaceNavigation } from '../../features/collaboration/use-workspace-navigation';
import { restoreCommandFocus, useShellStore } from '../stores/shell-store';
import { changeTheme } from '../../features/appearance/preference-actions';

export function CommandPalette() {
  const navigationItems = useWorkspaceNavigation();
  const navigate = useNavigate();
  const open = useShellStore((state) => state.commandOpen);
  const setOpen = useShellStore((state) => state.setCommandOpen);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="command-dialog"
        showClose={false}
        onCloseAutoFocus={restoreCommandFocus}
      >
        <DialogTitle className="sr-only">Command menu</DialogTitle>
        <DialogDescription className="sr-only">
          Find a page or change an appearance setting.
        </DialogDescription>
        <Command loop label="Search commands" vimBindings={false}>
          <div className="command-search">
            <Search size={19} aria-hidden="true" />
            <Command.Input
              autoFocus
              aria-label="Search commands"
              placeholder="Search commands…"
            />
            <DialogClose asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close command menu"
              >
                <X size={17} aria-hidden="true" />
              </Button>
            </DialogClose>
          </div>
          <Command.List label="Available commands">
            <Command.Empty>
              <p>No commands found</p>
              <span>Try a page name or appearance action.</span>
            </Command.Empty>
            <Command.Group heading="Pages">
              {navigationItems.map(({ to, command, icon: Icon }) => (
                <Command.Item
                  key={to}
                  value={command}
                  onSelect={() => {
                    useShellStore.getState().closeForNavigation();
                    void navigate({ to });
                  }}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{command}</span>
                  <kbd aria-hidden="true">↵</kbd>
                </Command.Item>
              ))}
            </Command.Group>
            <Command.Group heading="Appearance">
              <Command.Item
                value="Use light theme"
                keywords={['day', 'bright']}
                onSelect={() => {
                  changeTheme('light');
                  setOpen(false);
                }}
              >
                <Sun size={17} aria-hidden="true" />
                Use light theme
              </Command.Item>
              <Command.Item
                value="Use dark theme"
                keywords={['night']}
                onSelect={() => {
                  changeTheme('dark');
                  setOpen(false);
                }}
              >
                <Moon size={17} aria-hidden="true" />
                Use dark theme
              </Command.Item>
              <Command.Item
                value="Use system theme"
                keywords={['automatic', 'device']}
                onSelect={() => {
                  changeTheme('system');
                  setOpen(false);
                }}
              >
                <Laptop size={17} aria-hidden="true" />
                Use system theme
              </Command.Item>
            </Command.Group>
          </Command.List>
          <div className="command-footer" aria-hidden="true">
            <span>
              <kbd>↑↓</kbd> Navigate
            </span>
            <span>
              <kbd>↵</kbd> Select
            </span>
            <span>
              <kbd>esc</kbd> Close
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

import { Button, Menu, MenuContent, MenuItem, MenuTrigger } from '@crm/ui';
import { Plus } from 'lucide-react';
import {
  creatableRecords,
  NEW_MENU_ID,
} from '../../features/crm/creatable-records';
import { useWorkspaceContext } from '../../features/collaboration/use-workspace-context';
import { useShellStore } from '../stores/shell-store';

export function NewMenu() {
  const context = useWorkspaceContext();
  const records = context ? creatableRecords(context) : [];
  if (!records.length) return null;
  const start = (kind: (typeof records)[number]['kind']) =>
    useShellStore.getState().startCreating({ kind, name: '' });
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button id={NEW_MENU_ID} className="new-menu-trigger">
          <Plus size={16} aria-hidden="true" />
          <span>New</span>
        </Button>
      </MenuTrigger>
      <MenuContent
        align="end"
        onKeyDown={(event) => {
          if (event.metaKey || event.ctrlKey || event.altKey) return;
          const record = records.find(
            ({ shortcut }) => shortcut === event.key.toLowerCase(),
          );
          if (!record) return;
          event.preventDefault();
          start(record.kind);
        }}
      >
        {records.map(({ kind, title, shortcut, icon: Icon }) => (
          <MenuItem key={kind} onSelect={() => start(kind)}>
            <Icon size={16} aria-hidden="true" />
            {title}
            <kbd aria-hidden="true">{shortcut.toUpperCase()}</kbd>
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

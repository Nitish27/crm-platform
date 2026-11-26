import { Button, DropdownMenu as Menu, Tooltip } from '@crm/ui';
import { Check, Laptop, Moon, Sun } from 'lucide-react';
import { isThemePreference } from '../../features/appearance/preferences';
import { changeTheme } from '../../features/appearance/preference-actions';
import { usePreferencesStore } from '../../features/appearance/preferences-store';

const choices = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Laptop },
];

export function ThemeMenu() {
  const theme = usePreferencesStore((state) => state.theme);
  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Laptop;
  return (
    <Menu.Root>
      <Tooltip label="Change color theme" side="bottom">
        <Menu.Trigger asChild>
          <Button variant="ghost" size="icon" aria-label="Change color theme">
            <Icon size={18} aria-hidden="true" />
          </Button>
        </Menu.Trigger>
      </Tooltip>
      <Menu.Portal>
        <Menu.Content
          className="ui-menu"
          align="end"
          sideOffset={8}
          collisionPadding={12}
        >
          <Menu.Label className="ui-menu-label">Appearance</Menu.Label>
          <Menu.RadioGroup
            value={theme}
            onValueChange={(value) => {
              if (isThemePreference(value)) changeTheme(value);
            }}
          >
            {choices.map(({ value, label, icon: ChoiceIcon }) => (
              <Menu.RadioItem
                className="ui-menu-item"
                key={value}
                value={value}
              >
                <ChoiceIcon size={16} aria-hidden="true" />
                <span>{label}</span>
                <Menu.ItemIndicator className="ui-menu-indicator">
                  <Check size={15} aria-hidden="true" />
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

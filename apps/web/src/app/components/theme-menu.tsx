import {
  Button,
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
  Tooltip,
} from '@crm/ui';
import { Laptop, Moon, Sun } from 'lucide-react';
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
    <Menu>
      <Tooltip label="Change color theme" side="bottom">
        <MenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Change color theme">
            <Icon size={18} aria-hidden="true" />
          </Button>
        </MenuTrigger>
      </Tooltip>
      <MenuContent align="end">
        <MenuLabel>Appearance</MenuLabel>
        <MenuRadioGroup
          value={theme}
          onValueChange={(value) => {
            if (isThemePreference(value)) changeTheme(value);
          }}
        >
          {choices.map(({ value, label, icon: ChoiceIcon }) => (
            <MenuRadioItem key={value} value={value}>
              <ChoiceIcon size={16} aria-hidden="true" />
              <span>{label}</span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

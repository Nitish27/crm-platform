import { Laptop, Moon, Sun } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@crm/ui';
import { isThemePreference } from './preferences';
import { usePreferencesStore } from './preferences-store';
import { changeTheme } from './preference-actions';

const choices = [
  {
    value: 'light',
    name: 'Light',
    description: 'A little more daylight.',
    icon: Sun,
  },
  { value: 'dark', name: 'Dark', description: 'Easy on the eyes.', icon: Moon },
  {
    value: 'system',
    name: 'System',
    description: 'In sync with your device.',
    icon: Laptop,
  },
];

export function ThemeChoices() {
  const theme = usePreferencesStore((state) => state.theme);
  return (
    <RadioGroup
      value={theme}
      onValueChange={(value) => {
        if (isThemePreference(value)) changeTheme(value);
      }}
      aria-label="Color theme"
      className="theme-choices"
    >
      {choices.map(({ value, name, description, icon: Icon }) => (
        <RadioGroupItem key={value} value={value} aria-label={name}>
          <span
            className={`theme-preview theme-preview-${value}`}
            aria-hidden="true"
          >
            <span className="theme-mini-sidebar">
              <i />
              <i />
              <i />
            </span>
            <span className="theme-mini-main">
              <i />
              <i />
              <span>
                <i />
                <i />
              </span>
            </span>
          </span>
          <span className="theme-choice-title">
            <Icon size={16} aria-hidden="true" />
            {name}
          </span>
          <span className="theme-choice-description">{description}</span>
        </RadioGroupItem>
      ))}
    </RadioGroup>
  );
}

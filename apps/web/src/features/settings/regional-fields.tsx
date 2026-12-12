import type { ComponentProps } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { SelectField } from '@crm/ui';
import { TimeZoneField } from './time-zone-field';

const locales = [
  { value: 'en', label: 'English (international)' },
  { value: 'en-US', label: 'English (United States)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
];

export function RegionalFields({
  locale,
  timeZone,
  localeError,
  timeZoneError,
  workspace = false,
  disabled = false,
}: {
  locale: UseFormRegisterReturn;
  timeZone: ComponentProps<typeof TimeZoneField>['field'];
  localeError?: string | undefined;
  timeZoneError?: string | undefined;
  workspace?: boolean;
  disabled?: boolean;
}) {
  const prefix = workspace ? 'workspace' : 'personal';
  return (
    <>
      <SelectField
        id={`${prefix}-locale`}
        label={
          workspace
            ? 'Default date and number format'
            : 'Date and number format'
        }
        hint="Controls date and number formatting. The interface is in English."
        error={localeError}
        options={locales}
        {...locale}
        disabled={disabled}
      />
      <TimeZoneField
        id={`${prefix}-timezone`}
        label={workspace ? 'Default time zone' : 'Your time zone'}
        error={timeZoneError}
        field={timeZone}
        disabled={disabled}
      />
    </>
  );
}

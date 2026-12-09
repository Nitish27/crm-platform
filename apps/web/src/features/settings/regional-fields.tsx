import type { UseFormRegisterReturn } from 'react-hook-form';
import { Label } from '@crm/ui';
import { AuthField } from '../auth/auth-field';

export function RegionalFields({
  locale,
  timeZone,
  localeError,
  timeZoneError,
  workspace = false,
  disabled = false,
}: {
  locale: UseFormRegisterReturn;
  timeZone: UseFormRegisterReturn;
  localeError?: string | undefined;
  timeZoneError?: string | undefined;
  workspace?: boolean;
  disabled?: boolean;
}) {
  const prefix = workspace ? 'workspace' : 'personal';
  return (
    <>
      <div className="auth-field">
        <Label htmlFor={`${prefix}-locale`}>
          {workspace
            ? 'Default date and number format'
            : 'Date and number format'}
        </Label>
        <select
          id={`${prefix}-locale`}
          className="workspace-select"
          {...locale}
          disabled={disabled}
          aria-invalid={Boolean(localeError)}
          aria-describedby={`${prefix}-locale-hint`}
        >
          <option value="en">English (international)</option>
          <option value="en-US">English (United States)</option>
          <option value="en-GB">English (United Kingdom)</option>
        </select>
        <p id={`${prefix}-locale-hint`} className="auth-field-hint">
          Controls date and number formatting. The interface is in English.
        </p>
        {localeError && (
          <p className="auth-field-error" role="alert">
            {localeError}
          </p>
        )}
      </div>
      <AuthField
        id={`${prefix}-timezone`}
        label={workspace ? 'Default time zone' : 'Your time zone'}
        list="settings-timezones"
        maxLength={100}
        {...timeZone}
        disabled={disabled}
        error={timeZoneError}
        hint="Use a time zone such as UTC, Europe/London or Asia/Kolkata."
      />
      <datalist id="settings-timezones">
        {['UTC', ...Intl.supportedValuesOf('timeZone')].map((zone) => (
          <option key={zone} value={zone} />
        ))}
      </datalist>
    </>
  );
}

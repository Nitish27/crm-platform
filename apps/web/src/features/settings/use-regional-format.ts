import { useAccountSettings } from './queries';

export function useRegionalFormat(workspace?: {
  timeZone: string;
  defaultLocale: string;
}) {
  const account = useAccountSettings();
  const preferences = account.data?.preferences;
  const locale =
    preferences?.reviewedAt || !workspace
      ? (preferences?.locale ?? 'en')
      : workspace.defaultLocale;
  const timeZone =
    preferences?.reviewedAt || !workspace
      ? (preferences?.timeZone ?? 'UTC')
      : workspace.timeZone;
  return {
    date: (value: string) =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone,
      }).format(new Date(value)),
    time: (value: string) =>
      new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone }).format(
        new Date(value),
      ),
    /** A calendar date without a time, such as a due date. */
    day: (value: string, options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(
        new Date(value),
      ),
    number: (value: number) => new Intl.NumberFormat(locale).format(value),
    locale,
    timeZone,
  };
}

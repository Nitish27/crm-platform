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
    number: (value: number) => new Intl.NumberFormat(locale).format(value),
    timeZone,
  };
}

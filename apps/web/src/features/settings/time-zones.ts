import type { ComboboxOption } from '@crm/ui';

/** Some browsers still list cities under names that have since changed. */
const currentNames: Record<string, string> = {
  'America/Godthab': 'America/Nuuk',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Europe/Kiev': 'Europe/Kyiv',
};

function offset(timeZone: string) {
  return new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(new Date())
    .find((part) => part.type === 'timeZoneName')
    ?.value.replace('GMT', 'UTC');
}

export function currentZoneName(zone: string) {
  const name = currentNames[zone];
  if (!name) return zone;
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return name;
  } catch {
    return zone;
  }
}

export const zoneLabel = (zone: string) => zone.replaceAll('_', ' ');

let options: ComboboxOption[] | undefined;
export function timeZoneOptions() {
  options ??= [
    ...new Set([
      'UTC',
      ...Intl.supportedValuesOf('timeZone').map(currentZoneName),
    ]),
  ].map((zone) => ({
    value: zone,
    label: zoneLabel(zone),
    description: zone === 'UTC' ? undefined : offset(zone),
  }));
  return options;
}

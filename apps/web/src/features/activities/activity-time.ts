/**
 * Days and times in the person's own time zone. The feed groups entries by
 * the day they happened there, and the log form reads and writes times there.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const parts = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let format = parts.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    parts.set(timeZone, format);
  }
  return format;
}

/** The wall-clock fields of an instant in a zone. */
function wallClock(time: number, timeZone: string) {
  const fields = Object.fromEntries(
    formatter(timeZone)
      .formatToParts(new Date(time))
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  ) as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;
  return fields;
}

/** How far the zone's clock is ahead of UTC at an instant. */
function offset(time: number, timeZone: string) {
  const { year, month, day, hour, minute, second } = wallClock(time, timeZone);
  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  return asUtc - Math.floor(time / 1000) * 1000;
}

/** The instant a wall-clock time in a zone names. */
function fromWallClock(wall: number, timeZone: string) {
  const guess = wall - offset(wall, timeZone);
  // A second look settles times next to a daylight-saving change.
  return wall - offset(guess, timeZone);
}

const pad = (value: number) => String(value).padStart(2, '0');

/** YYYY-MM-DD of an instant in a zone. */
export function zonedDay(iso: string, timeZone: string): string {
  const { year, month, day } = wallClock(Date.parse(iso), timeZone);
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** The instant a calendar day starts in a zone. */
export function startOfZonedDay(day: string, timeZone: string): string {
  return new Date(
    fromWallClock(Date.parse(day + 'T00:00:00.000Z'), timeZone),
  ).toISOString();
}

/** A date-time field value (YYYY-MM-DDTHH:mm) typed in a zone, as an instant. */
export function zonedInputToIso(local: string, timeZone: string): string {
  return new Date(
    fromWallClock(Date.parse(local + ':00.000Z'), timeZone),
  ).toISOString();
}

/** An instant as a date-time field value (YYYY-MM-DDTHH:mm) in a zone. */
export function isoToZonedInput(iso: string, timeZone: string): string {
  const { year, month, day, hour, minute } = wallClock(
    Date.parse(iso),
    timeZone,
  );
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(day + 'T00:00:00.000Z') + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

export type ActivityPeriod = 'today' | '7d' | '30d';
const periodDays: Record<ActivityPeriod, number> = {
  today: 0,
  '7d': 6,
  '30d': 29,
};

/** The start of a period that ends now, counted in whole days in a zone. */
export function periodRange(
  period: ActivityPeriod,
  now: Date,
  timeZone: string,
): { from: string } {
  const today = zonedDay(now.toISOString(), timeZone);
  return {
    from: startOfZonedDay(addDays(today, -periodDays[period]), timeZone),
  };
}

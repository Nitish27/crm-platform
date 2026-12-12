import type { Prisma } from '../generated/prisma/client.js';

/** The calendar day of an instant in a time zone, as YYYY-MM-DD. */
export function localDay(timeZone: string, instant: Date) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

const minute = 60 * 1000;

/** The first minute of a calendar day, found by bisecting the zone's real offsets. */
function startOfDay(timeZone: string, day: string) {
  const midnight = new Date(`${day}T00:00:00.000Z`).getTime() / minute;
  let before = midnight - 15 * 60;
  let within = midnight + 13 * 60;
  while (within - before > 1) {
    const middle = Math.floor((before + within) / 2);
    if (localDay(timeZone, new Date(middle * minute)) < day) before = middle;
    else within = middle;
  }
  return new Date(within * minute);
}

/** The instants that fall on a calendar day in a time zone. */
export function dayBounds(timeZone: string, day: string) {
  const next = new Date(`${day}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return {
    gte: startOfDay(timeZone, day),
    lt: startOfDay(timeZone, next.toISOString().slice(0, 10)),
  };
}

export async function workspaceDay(
  db: Prisma.TransactionClient,
  organizationId: string,
) {
  const settings = await db.organizationSetting.findUnique({
    where: { organizationId },
    select: { timeZone: true },
  });
  const timeZone = settings?.timeZone ?? 'UTC';
  const day = localDay(timeZone, new Date());
  return { timeZone, day, date: new Date(`${day}T00:00:00.000Z`) };
}

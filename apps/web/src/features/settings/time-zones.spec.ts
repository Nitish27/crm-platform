import { expect, it } from 'vitest';
import { timeZoneSchema } from '@crm/contracts';
import { currentZoneName, timeZoneOptions } from './time-zones';

it('offers each time zone once, under its current name', () => {
  const values = timeZoneOptions().map((option) => option.value);
  expect(new Set(values).size).toBe(values.length);
  expect(values).toContain('Asia/Kolkata');
  expect(values).not.toContain('Asia/Calcutta');
  expect(currentZoneName('Europe/Paris')).toBe('Europe/Paris');
  expect(
    timeZoneOptions().find((option) => option.value === 'Asia/Kolkata')
      ?.description,
  ).toBe('UTC+05:30');
});

it('only offers time zones that the API accepts', () => {
  for (const { value } of timeZoneOptions())
    expect(timeZoneSchema.safeParse(value).success).toBe(true);
});

import { z } from 'zod';
import {
  activityKindSchema,
  activityOutcomeSchema,
  activityRecordKindSchema,
  type ActivityQuery,
} from '@crm/contracts';
import { periodRange } from './activity-time';

export const activityPeriodSchema = z.enum(['today', '7d', '30d']);
const fields = {
  type: activityKindSchema,
  /** Yourself, workflows, or one member by membership ID. */
  people: z.union([z.literal('me'), z.literal('automation'), z.uuid()]),
  record: activityRecordKindSchema,
  period: activityPeriodSchema,
  outcome: activityOutcomeSchema,
  view: z.enum(['compact', 'detailed']),
  /** The entry whose panel is open. */
  activity: z.uuid(),
};
type Fields = { [Key in keyof typeof fields]: z.infer<(typeof fields)[Key]> };
export type ActivitySearch = Partial<Fields>;
export type ActivityViewMode = Fields['view'];

/** Reads the address and leaves out anything this page does not understand. */
export function parseActivitySearch(
  search: Record<string, unknown>,
): ActivitySearch {
  return Object.fromEntries(
    Object.entries(fields).flatMap(([name, schema]) => {
      const value = schema.safeParse(search[name]);
      return value.success ? [[name, value.data]] : [];
    }),
  );
}

export type FeedQuery = Partial<
  Pick<ActivityQuery, 'kind' | 'author' | 'recordType' | 'from' | 'outcome'>
>;

/** The feed request for the filters in the address. */
export function feedQuery(
  search: ActivitySearch,
  timeZone: string,
  now: Date,
): FeedQuery {
  return {
    ...(search.type ? { kind: search.type } : {}),
    ...(search.people ? { author: search.people } : {}),
    ...(search.record ? { recordType: search.record } : {}),
    ...(search.period ? periodRange(search.period, now, timeZone) : {}),
    ...(search.outcome ? { outcome: search.outcome } : {}),
  };
}

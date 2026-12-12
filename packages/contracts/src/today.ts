import { z } from 'zod';
import { activityViewSchema } from './activities';
import { crmRecordSummarySchema } from './crm';
import { DEAL_CURRENCIES, dealViewSchema } from './deals';
import { salesSignalSchema } from './sales-recommendations';

export const TODAY_TASK_LIMIT = 8;
export const TODAY_DEAL_LIMIT = 5;
export const TODAY_MEETING_LIMIT = 10;

const count = z.number().int().nonnegative();

/** What one member should look at today. A section is null without its grants. */
export const todaySchema = z.strictObject({
  /** The current calendar day in the workspace time zone. */
  date: z.iso.date(),
  tasks: z
    .strictObject({
      overdueCount: count,
      todayCount: count,
      /** Open tasks assigned to this member, oldest due date first. */
      items: z.array(activityViewSchema).max(TODAY_TASK_LIMIT),
    })
    .nullable(),
  deals: z
    .strictObject({
      /** Open deals this member owns, plus unassigned ones, with a signal. */
      total: count,
      items: z
        .array(
          z.strictObject({ deal: dealViewSchema, signal: salesSignalSchema }),
        )
        .max(TODAY_DEAL_LIMIT),
      /** The most common currency among recent deals, null without deals. */
      currency: z.enum(DEAL_CURRENCIES).nullable(),
    })
    .nullable(),
  meetings: z
    .array(
      z.strictObject({
        id: z.uuid(),
        title: z.string(),
        startsAt: z.iso.datetime(),
        endsAt: z.iso.datetime(),
        contact: crmRecordSummarySchema.nullable(),
      }),
    )
    .max(TODAY_MEETING_LIMIT)
    .nullable(),
});
export type Today = z.infer<typeof todaySchema>;

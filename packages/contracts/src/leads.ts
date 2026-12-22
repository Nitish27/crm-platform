import { z } from 'zod';
import {
  checkLeadDisqualification,
  crmRecordSummarySchema,
  editableLeadStatusSchema,
  leadDisqualificationInputSchema,
  leadListViewSchema,
  leadStatusSchema,
  type LeadQueue,
  type OpenLeadStatus,
} from './crm';
import { revisionSchema } from './settings';

/** A batch moves every listed lead or none of them. */
export const MAX_LEAD_BATCH = 50;
export const leadStatusBatchSchema = z
  .strictObject({
    leads: z
      .array(z.strictObject({ id: z.uuid(), revision: revisionSchema }))
      .min(1, 'Select at least one lead.')
      .max(MAX_LEAD_BATCH, `Select up to ${MAX_LEAD_BATCH} leads.`),
    status: editableLeadStatusSchema,
    disqualification: leadDisqualificationInputSchema.optional(),
  })
  .superRefine((value, context) => {
    checkLeadDisqualification(value, context);
    const seen = new Set<string>();
    value.leads.forEach((lead, index) => {
      if (seen.has(lead.id))
        context.addIssue({
          code: 'custom',
          path: ['leads', index, 'id'],
          message: 'Select each lead once.',
        });
      seen.add(lead.id);
    });
  });
export const leadStatusBatchResultSchema = z.strictObject({
  updated: z.number().int().nonnegative(),
});

/** Counts stop one past this, and the page then shows "1,000+". */
export const MAX_LEAD_COUNT = 1000;
const leadCount = z
  .number()
  .int()
  .min(0)
  .max(MAX_LEAD_COUNT + 1);
export const leadCountsQuerySchema = z.strictObject({
  q: z.string().trim().max(100, 'Use a shorter search.').default(''),
  view: leadListViewSchema.default('mine'),
  owner: z.enum(['mine', 'unassigned']).optional(),
  status: leadStatusSchema.optional(),
});
export const leadCountsSchema = z.strictObject({
  views: z.strictObject({
    mine: leadCount,
    unassigned: leadCount,
    open: leadCount,
    closed: leadCount,
  }),
  queues: z.strictObject({
    first_touch: leadCount,
    over_target: leadCount,
    no_next_step: leadCount,
    follow_up_due: leadCount,
  } satisfies Record<LeadQueue, typeof leadCount>),
  statuses: z.strictObject({
    NEW: leadCount,
    ATTEMPTING: leadCount,
    CONNECTED: leadCount,
    QUALIFIED: leadCount,
  } satisfies Record<OpenLeadStatus, typeof leadCount>),
});

const matchText = (max: number) => z.string().trim().max(max).optional();
export const MAX_LEAD_MATCHES = 3;
/** Phone numbers match only with this many digits or more. */
export const MIN_LEAD_MATCH_DIGITS = 7;
export const leadMatchQuerySchema = z.strictObject({
  email: matchText(254),
  phone: matchText(50),
  firstName: matchText(100),
  lastName: matchText(100),
  companyName: matchText(120),
  excludeLeadId: z.uuid().optional(),
});
export const leadMatchesSchema = z.strictObject({
  leads: z
    .array(
      z.strictObject({
        id: z.uuid(),
        name: z.string(),
        status: leadStatusSchema,
        owner: crmRecordSummarySchema.nullable(),
      }),
    )
    .max(MAX_LEAD_MATCHES),
  contacts: z
    .array(
      z.strictObject({
        id: z.uuid(),
        name: z.string(),
        company: z.string().nullable(),
      }),
    )
    .max(MAX_LEAD_MATCHES),
});

export const LEAD_STATUS_CAUSES = [
  'CREATED',
  'MEMBER',
  'ACTIVITY',
  'REOPEN',
  'CONVERSION',
] as const;
export const leadStatusCauseSchema = z.enum(LEAD_STATUS_CAUSES);
export const MAX_LEAD_HISTORY = 100;
export const leadHistorySchema = z.strictObject({
  changes: z
    .array(
      z.strictObject({
        id: z.uuid(),
        from: leadStatusSchema.nullable(),
        to: leadStatusSchema,
        cause: leadStatusCauseSchema,
        actorName: z.string().nullable(),
        reason: crmRecordSummarySchema.nullable(),
        at: z.iso.datetime(),
      }),
    )
    .max(MAX_LEAD_HISTORY),
});

/** Response targets in minutes, counted in calendar time. */
export const LEAD_RESPONSE_TARGETS = [
  15, 30, 60, 120, 240, 1440, 2880,
] as const;
export const DEFAULT_LEAD_RESPONSE_MINUTES = 60;
export const DEFAULT_LEAD_SOURCES = [
  'Website',
  'Referral',
  'Event',
  'Outbound',
  'Partner',
  'Paid ads',
  'Other',
] as const;
export const DEFAULT_DISQUALIFY_REASONS: readonly {
  name: string;
  suggestReopenDays: number | null;
}[] = [
  { name: 'Not a fit', suggestReopenDays: null },
  { name: 'No budget', suggestReopenDays: null },
  { name: 'Bad timing', suggestReopenDays: 90 },
  { name: 'No response', suggestReopenDays: 30 },
  { name: 'Chose a competitor', suggestReopenDays: null },
  { name: 'Duplicate', suggestReopenDays: null },
  { name: 'Spam or invalid', suggestReopenDays: null },
];
export const MAX_LEAD_SOURCES = 50;
export const MAX_DISQUALIFY_REASONS = 30;
/** How far ahead a disqualified lead may be scheduled to reopen. */
export const MAX_LEAD_REOPEN_DAYS = 730;

export const leadSettingsSchema = z.strictObject({
  revision: revisionSchema,
  responseTargetMinutes: z.number().int().positive(),
  sources: z.array(
    z.strictObject({ id: z.uuid(), name: z.string(), archived: z.boolean() }),
  ),
  reasons: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      suggestReopenDays: z.number().int().nullable(),
      archived: z.boolean(),
    }),
  ),
});
const settingName = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'Enter a name.')
    .max(max)
    .regex(/^[^\p{Cc}]*$/u, 'Remove control characters.');
const uniqueNames = (
  entries: readonly { id?: string | undefined; name: string }[],
  list: 'sources' | 'reasons',
  context: z.RefinementCtx<LeadSettingsUpdate>,
) => {
  const names = new Set<string>();
  const ids = new Set<string>();
  entries.forEach((entry, index) => {
    const key = entry.name.trim().toLowerCase();
    if (names.has(key))
      context.addIssue({
        code: 'custom',
        path: [list, index, 'name'],
        message: 'Use a name only once.',
      });
    names.add(key);
    if (entry.id && ids.has(entry.id))
      context.addIssue({
        code: 'custom',
        path: [list, index, 'id'],
        message: 'List each choice once.',
      });
    if (entry.id) ids.add(entry.id);
  });
};
export const leadSettingsUpdateSchema = z
  .strictObject({
    revision: revisionSchema,
    responseTargetMinutes: z.literal(LEAD_RESPONSE_TARGETS, {
      error: 'Choose a response target from the list.',
    }),
    sources: z
      .array(
        z.strictObject({
          id: z.uuid().optional(),
          name: settingName(100),
          archived: z.boolean(),
        }),
      )
      .max(MAX_LEAD_SOURCES, `Keep up to ${MAX_LEAD_SOURCES} sources.`),
    reasons: z
      .array(
        z.strictObject({
          id: z.uuid().optional(),
          name: settingName(80),
          suggestReopenDays: z.number().int().min(1).max(365).nullable(),
          archived: z.boolean(),
        }),
      )
      .max(
        MAX_DISQUALIFY_REASONS,
        `Keep up to ${MAX_DISQUALIFY_REASONS} reasons.`,
      ),
  })
  .superRefine((value, context) => {
    uniqueNames(value.sources, 'sources', context);
    uniqueNames(value.reasons, 'reasons', context);
    if (!value.reasons.some((reason) => !reason.archived))
      context.addIssue({
        code: 'custom',
        path: ['reasons'],
        message: 'Keep at least one reason.',
      });
  });

export type LeadStatusBatch = z.infer<typeof leadStatusBatchSchema>;
export type LeadStatusBatchResult = z.infer<typeof leadStatusBatchResultSchema>;
export type LeadCountsQuery = z.infer<typeof leadCountsQuerySchema>;
export type LeadCounts = z.infer<typeof leadCountsSchema>;
export type LeadMatchQuery = z.infer<typeof leadMatchQuerySchema>;
export type LeadMatches = z.infer<typeof leadMatchesSchema>;
export type LeadStatusCause = z.infer<typeof leadStatusCauseSchema>;
export type LeadHistory = z.infer<typeof leadHistorySchema>;
export type LeadSettings = z.infer<typeof leadSettingsSchema>;
export type LeadSettingsUpdate = z.infer<typeof leadSettingsUpdateSchema>;

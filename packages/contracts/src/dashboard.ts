import { z } from 'zod';
import { crmRecordSummarySchema, leadViewSchema } from './crm';
import { DEAL_CURRENCIES, dealViewSchema } from './deals';
import { salesSignalSchema } from './sales-recommendations';

export const MAX_DASHBOARD_DAYS = 366;
export const DASHBOARD_ATTENTION_LIMIT = 8;
export const DASHBOARD_RECORDS_LIMIT = 25;
export const MAX_DASHBOARD_KPIS = 6;

export const DASHBOARD_RANGES = [
  'today',
  'yesterday',
  'last7',
  'last30',
  'last90',
  'this_month',
  'last_month',
  'this_quarter',
  'last_quarter',
  'this_year',
  'custom',
] as const;
export const DASHBOARD_RANGE_LABELS: Record<DashboardRange, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  last7: 'Last 7 days',
  last30: 'Last 30 days',
  last90: 'Last 90 days',
  this_month: 'This month',
  last_month: 'Last month',
  this_quarter: 'This quarter',
  last_quarter: 'Last quarter',
  this_year: 'This year',
  custom: 'Custom range',
};
export const DASHBOARD_COMPARISONS = [
  'period',
  'month',
  'quarter',
  'year',
  'none',
] as const;
export const DASHBOARD_COMPARISON_LABELS: Record<DashboardComparison, string> =
  {
    period: 'Previous period',
    month: 'A month earlier',
    quarter: 'A quarter earlier',
    year: 'A year earlier',
    none: 'No comparison',
  };
export const dashboardRangeSchema = z.enum(DASHBOARD_RANGES);
export const dashboardComparisonSchema = z.enum(DASHBOARD_COMPARISONS);
export const dashboardHorizonSchema = z.enum(['month', 'quarter']);
/** The current member, records without an owner, or one membership. */
export const dashboardOwnerSchema = z.union([
  z.enum(['mine', 'unassigned']),
  z.uuid(),
]);

const filters = {
  /** The API picks the most used currency when this is missing. */
  currency: z.enum(DEAL_CURRENCIES).optional(),
  pipelineId: z.uuid().optional(),
  teamId: z.uuid().optional(),
  owner: dashboardOwnerSchema.optional(),
};
const period = {
  range: dashboardRangeSchema.default('last30'),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  compare: dashboardComparisonSchema.default('period'),
};
const DAY = 24 * 60 * 60 * 1000;

function periodRules(
  {
    range,
    from,
    to,
  }: {
    range: DashboardRange;
    from?: string | undefined;
    to?: string | undefined;
  },
  context: z.RefinementCtx,
) {
  const issue = (path: 'from' | 'to', message: string) =>
    context.addIssue({ code: 'custom', path: [path], message });
  if (range !== 'custom') {
    if (from || to)
      issue(from ? 'from' : 'to', 'Choose a custom range to set dates.');
    return;
  }
  if (!from) return issue('from', 'Choose a start date.');
  if (!to) return issue('to', 'Choose an end date.');
  const days = (Date.parse(to) - Date.parse(from)) / DAY + 1;
  if (days < 1) issue('to', 'End on or after the start date.');
  else if (days > MAX_DASHBOARD_DAYS)
    issue('to', `Choose at most ${MAX_DASHBOARD_DAYS} days.`);
}

export const dashboardFilterSchema = z.strictObject(filters);
export const dashboardQuerySchema = z
  .strictObject({ ...filters, ...period })
  .superRefine(periodRules);
export const dashboardForecastQuerySchema = z.strictObject({
  ...filters,
  horizon: dashboardHorizonSchema.default('month'),
});
const offset = z.coerce.number().int().min(0).max(100_000).default(0);
export const dashboardAttentionQuerySchema = z.strictObject({
  ...filters,
  signal: salesSignalSchema.optional(),
  offset,
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(DASHBOARD_RECORDS_LIMIT)
    .default(DASHBOARD_ATTENTION_LIMIT),
});

/** The records behind one number. Each set uses that number's own rules. */
export const DASHBOARD_DEAL_SETS = ['won', 'lost', 'open', 'forecast'] as const;
export const DASHBOARD_LEAD_SETS = [
  'created',
  'worked',
  'qualified',
  'converted',
  'with_deal',
  'won_lead',
] as const;
export const dashboardRecordsQuerySchema = z
  .strictObject({
    ...filters,
    ...period,
    set: z.enum([...DASHBOARD_DEAL_SETS, ...DASHBOARD_LEAD_SETS]),
    stageId: z.uuid().optional(),
    /** An empty string means leads with no source recorded. */
    source: z.string().max(100).optional(),
    horizon: dashboardHorizonSchema.default('month'),
    offset,
  })
  .superRefine(periodRules);

const count = z.number().int().nonnegative();
const money = z.string().regex(/^\d+\.\d{2}$/);
const rate = z.number().min(0).max(100).nullable();
const currency = z.enum(DEAL_CURRENCIES).nullable();
const days = z.number().nonnegative().nullable();

/** Calendar days in the workspace time zone, both ends included. */
export const dashboardPeriodSchema = z.strictObject({
  from: z.iso.date(),
  to: z.iso.date(),
});
const periods = {
  period: dashboardPeriodSchema,
  comparison: dashboardPeriodSchema.nullable(),
};

export const dashboardOptionsSchema = z.strictObject({
  today: z.iso.date(),
  timeZone: z.string(),
  currency,
  currencies: z.array(
    z.strictObject({ code: z.enum(DEAL_CURRENCIES), deals: count }),
  ),
  pipelines: z.array(crmRecordSummarySchema),
  teams: z.array(crmRecordSummarySchema),
  owners: z.array(crmRecordSummarySchema),
  /** False until the first record exists. Null without the read grant. */
  hasDeals: z.boolean().nullable(),
  hasLeads: z.boolean().nullable(),
});

const dealTotals = z.strictObject({
  wonAmount: money,
  wonCount: count,
  lostCount: count,
  /** Won deals without an amount. They count as deals but add no value. */
  wonUnpriced: count,
  winRate: rate,
  averageAmount: money.nullable(),
  cycleDays: days,
});
const leadTotals = z.strictObject({
  created: count,
  converted: count,
  conversionRate: rate,
});
export const dashboardTargetSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('set'), amount: money }),
  /** At least one month in the period has no target. */
  z.strictObject({ status: z.literal('missing') }),
  /** Targets cover the whole workspace, so a narrower view has none. */
  z.strictObject({ status: z.literal('filtered') }),
]);
export const dashboardSummarySchema = z.strictObject({
  ...periods,
  currency,
  deals: z
    .strictObject({
      current: dealTotals,
      previous: dealTotals.nullable(),
      open: z.strictObject({
        count,
        amount: money,
        weighted: money,
        unpriced: count,
      }),
      target: dashboardTargetSchema,
      /** One entry for every day, including days without a win. */
      days: z.array(
        z.strictObject({
          date: z.iso.date(),
          amount: money,
          count,
          lost: count,
          target: money.nullable(),
        }),
      ),
      previousDays: z.array(
        z.strictObject({ date: z.iso.date(), amount: money, count }),
      ),
    })
    .nullable(),
  leads: z
    .strictObject({
      current: leadTotals,
      previous: leadTotals.nullable(),
      days: z.array(z.strictObject({ date: z.iso.date(), count })),
    })
    .nullable(),
  tasks: z
    .strictObject({
      completed: count,
      previousCompleted: count.nullable(),
      overdue: count,
    })
    .nullable(),
});

export const dashboardPipelineSchema = z.strictObject({
  currency,
  count,
  amount: money,
  weighted: money,
  unpriced: count,
  averageAgeDays: days,
  stages: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      pipeline: crmRecordSummarySchema,
      probability: z.number().int().min(0).max(100),
      count,
      amount: money,
      weighted: money,
      averageAgeDays: days,
    }),
  ),
});

export const dashboardForecastSchema = z.strictObject({
  horizon: dashboardHorizonSchema,
  period: dashboardPeriodSchema,
  today: z.iso.date(),
  currency,
  target: dashboardTargetSchema,
  won: z.strictObject({ count, amount: money }),
  /** Open deals expected to close by the end of the period. */
  open: z.strictObject({
    count,
    amount: money,
    weighted: money,
    unpriced: count,
  }),
  /** Open deals due before the period. They are not in the forecast. */
  late: z.strictObject({ count, amount: money }),
  undated: count,
  /** Open value due divided by the target still to win. */
  coverage: z.number().nonnegative().nullable(),
});

export const dashboardLeadsSchema = z.strictObject({
  ...periods,
  currency,
  /** One group of leads followed forward, so no step exceeds the last. */
  funnel: z.array(
    z.strictObject({
      step: z.enum(DASHBOARD_LEAD_SETS),
      count,
      previous: count.nullable(),
    }),
  ),
  disqualified: count,
  sources: z.array(
    z.strictObject({
      source: z.string(),
      leads: count,
      qualified: count,
      converted: count,
      won: count.nullable(),
      wonAmount: money.nullable(),
    }),
  ),
  /** Leads in sources beyond the listed ones. */
  otherLeads: count,
});

export const dashboardTeamSchema = z.strictObject({
  ...periods,
  currency,
  members: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      role: z.string(),
      openCount: count,
      openAmount: money,
      wonCount: count,
      wonAmount: money,
      lostCount: count,
      winRate: rate,
      leads: count.nullable(),
      qualifiedLeads: count.nullable(),
      tasksCompleted: count.nullable(),
      overdueTasks: count.nullable(),
    }),
  ),
  truncated: z.boolean(),
});

const nextOffset = count.nullable();
export const dashboardAttentionSchema = z.strictObject({
  total: count,
  counts: z.record(salesSignalSchema, count),
  nextOffset,
  items: z.array(
    z.strictObject({
      deal: dealViewSchema,
      /** Strongest first. */
      signals: z.array(salesSignalSchema).min(1),
    }),
  ),
});
export const dashboardRecordsSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('deals'),
    total: count,
    nextOffset,
    deals: z.array(dealViewSchema),
  }),
  z.strictObject({
    kind: z.literal('leads'),
    total: count,
    nextOffset,
    leads: z.array(leadViewSchema),
  }),
]);

export const DASHBOARD_VIEWS = [
  'overview',
  'team',
  'mine',
  'workspace',
] as const;
export const DASHBOARD_WIDGETS = [
  'kpis',
  'revenue',
  'forecast',
  'insights',
  'pipeline',
  'funnel',
  'sources',
  'attention',
  'priorities',
  'team',
  'activity',
  'people',
  'setup',
] as const;
export const DASHBOARD_KPIS = [
  'won',
  'winRate',
  'openPipeline',
  'weightedPipeline',
  'newLeads',
  'leadConversion',
  'averageDeal',
  'salesCycle',
  'lostDeals',
  'tasksCompleted',
  'overdueTasks',
] as const;
/** Columns out of twelve on a wide screen. */
export const DASHBOARD_WIDGET_SIZES = [4, 6, 8, 12] as const;
export const dashboardViewSchema = z.enum(DASHBOARD_VIEWS);
export const dashboardWidgetSchema = z.enum(DASHBOARD_WIDGETS);
export const dashboardKpiSchema = z.enum(DASHBOARD_KPIS);

const unique = <T>(values: T[]) => new Set(values).size === values.length;
const layout = z
  .array(
    z.strictObject({
      id: dashboardWidgetSchema,
      size: z.literal(DASHBOARD_WIDGET_SIZES),
    }),
  )
  .max(DASHBOARD_WIDGETS.length)
  .refine((items) => unique(items.map(({ id }) => id)), 'Use a widget once.');
export const dashboardSettingsSchema = z.strictObject({
  view: dashboardViewSchema.nullable(),
  range: dashboardRangeSchema.exclude(['custom']).nullable(),
  compare: dashboardComparisonSchema.nullable(),
  layouts: z.partialRecord(dashboardViewSchema, layout),
  kpis: z.partialRecord(
    dashboardViewSchema,
    z
      .array(dashboardKpiSchema)
      .min(1)
      .max(MAX_DASHBOARD_KPIS)
      .refine(unique, 'Use a metric once.'),
  ),
});
const settingsRevision = z.number().int().min(0).max(2147483646).nullable();
export const dashboardPreferenceInputSchema = z.strictObject({
  settings: dashboardSettingsSchema,
  /** The revision these changes started from. Null before the first save. */
  revision: settingsRevision,
});
export const dashboardPreferenceSchema = z.strictObject({
  settings: dashboardSettingsSchema.nullable(),
  revision: settingsRevision,
});

export type DashboardRange = (typeof DASHBOARD_RANGES)[number];
export type DashboardComparison = (typeof DASHBOARD_COMPARISONS)[number];
export type DashboardHorizon = z.infer<typeof dashboardHorizonSchema>;
export type DashboardFilters = z.infer<typeof dashboardFilterSchema>;
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
export type DashboardForecastQuery = z.infer<
  typeof dashboardForecastQuerySchema
>;
export type DashboardAttentionQuery = z.infer<
  typeof dashboardAttentionQuerySchema
>;
export type DashboardRecordsQuery = z.infer<typeof dashboardRecordsQuerySchema>;
export type DashboardLeadSet = (typeof DASHBOARD_LEAD_SETS)[number];
export type DashboardRecordSet = DashboardRecordsQuery['set'];
export type DashboardPeriod = z.infer<typeof dashboardPeriodSchema>;
export type DashboardOptions = z.infer<typeof dashboardOptionsSchema>;
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;
export type DashboardTarget = z.infer<typeof dashboardTargetSchema>;
export type DashboardPipeline = z.infer<typeof dashboardPipelineSchema>;
export type DashboardForecast = z.infer<typeof dashboardForecastSchema>;
export type DashboardLeads = z.infer<typeof dashboardLeadsSchema>;
export type DashboardTeam = z.infer<typeof dashboardTeamSchema>;
export type DashboardAttention = z.infer<typeof dashboardAttentionSchema>;
export type DashboardRecords = z.infer<typeof dashboardRecordsSchema>;
export type DashboardView = z.infer<typeof dashboardViewSchema>;
export type DashboardWidget = z.infer<typeof dashboardWidgetSchema>;
export type DashboardKpi = z.infer<typeof dashboardKpiSchema>;
export type DashboardWidgetSize = (typeof DASHBOARD_WIDGET_SIZES)[number];
export type DashboardSettings = z.infer<typeof dashboardSettingsSchema>;
export type DashboardPreference = z.infer<typeof dashboardPreferenceSchema>;
export type DashboardPreferenceInput = z.infer<
  typeof dashboardPreferenceInputSchema
>;

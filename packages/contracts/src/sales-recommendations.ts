import { z } from 'zod';
import { salesReportQuerySchema } from './sales';

export const SALES_RECOMMENDATION_CANDIDATES = 24;
export const SALES_RECOMMENDATION_LIMIT = 5;
export const salesSignalSchema = z.enum([
  'OVERDUE_TASK',
  'PAST_CLOSE_DATE',
  'MISSING_CLOSE_DATE',
  'MISSING_AMOUNT',
  'UNASSIGNED',
  'STALE',
]);
export type SalesSignal = z.infer<typeof salesSignalSchema>;

export const salesRecommendationLabels = {
  OVERDUE_TASK: {
    title: 'Review overdue follow-ups',
    evidence: 'This deal has an unfinished task past its due date.',
  },
  PAST_CLOSE_DATE: {
    title: 'Confirm the close date',
    evidence: 'This open deal is past its expected close date.',
  },
  MISSING_CLOSE_DATE: {
    title: 'Set an expected close date',
    evidence: 'This deal has no expected close date.',
  },
  MISSING_AMOUNT: {
    title: 'Confirm the deal amount',
    evidence: 'This deal has no amount recorded.',
  },
  UNASSIGNED: {
    title: 'Choose a deal owner',
    evidence: 'This deal is unassigned.',
  },
  STALE: {
    title: 'Review the deal’s next step',
    evidence: 'The deal record has gone at least 14 days without an update.',
  },
} satisfies Record<SalesSignal, { title: string; evidence: string }>;

export const salesRecommendationAccessSchema = z.strictObject({
  available: z.boolean(),
});
export const rankedSalesSignalsSchema = z.strictObject({
  picks: z
    .array(
      z.strictObject({
        ref: z.number().int().min(1).max(SALES_RECOMMENDATION_CANDIDATES),
        signal: salesSignalSchema,
      }),
    )
    .min(1)
    .max(SALES_RECOMMENDATION_LIMIT),
});
export const salesRecommendationsSchema = salesReportQuerySchema.extend({
  analyzedDeals: z.number().int().min(0).max(SALES_RECOMMENDATION_CANDIDATES),
  recommendations: z
    .array(
      z.strictObject({
        dealId: z.uuid(),
        dealName: z.string(),
        signal: salesSignalSchema,
      }),
    )
    .max(SALES_RECOMMENDATION_LIMIT),
});

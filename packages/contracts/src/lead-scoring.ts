import { z } from 'zod';
import { revisionSchema } from './settings';
import type { LeadStatus } from './crm';

export const LEAD_SCORE_MIN_OUTCOMES = 5;
export const LEAD_SCORE_SAMPLE_LIMIT = 250;
export const LEAD_SCORE_MODEL = 'workspace-naive-bayes-v1';

export const LEAD_SCORE_FACTOR_LABELS = {
  CONTACT_METHOD: 'Email or phone',
  COMPANY: 'Company name',
  TITLE: 'Job title',
  SOURCE: 'Lead source',
} as const;
const factor = z.enum(
  Object.keys(
    LEAD_SCORE_FACTOR_LABELS,
  ) as (keyof typeof LEAD_SCORE_FACTOR_LABELS)[],
);
const outcomeCount = z.number().int().min(0).max(LEAD_SCORE_SAMPLE_LIMIT);
export const leadScoreHistorySchema = z.strictObject({
  converted: outcomeCount,
  disqualified: outcomeCount,
});

export const leadScoreSnapshotSchema = z.strictObject({
  model: z.literal(LEAD_SCORE_MODEL),
  value: z.number().int().min(1).max(99),
  leadRevision: revisionSchema,
  generatedAt: z.iso.datetime(),
  history: leadScoreHistorySchema,
  factors: z
    .array(
      z.strictObject({
        key: factor,
        present: z.boolean(),
        impact: z.enum(['HIGHER', 'LOWER', 'NEUTRAL']),
      }),
    )
    .length(Object.keys(LEAD_SCORE_FACTOR_LABELS).length),
});

export const leadScoreReadinessSchema = z.strictObject({
  history: leadScoreHistorySchema,
});
export const leadScoreResultSchema = z.strictObject({
  score: leadScoreSnapshotSchema,
});
export type LeadScoreFactor = z.infer<typeof factor>;
export type LeadScoreHistory = z.infer<typeof leadScoreHistorySchema>;
export type LeadScoreSnapshot = z.infer<typeof leadScoreSnapshotSchema>;

export function canScoreFromHistory({
  converted,
  disqualified,
}: LeadScoreHistory) {
  return Math.min(converted, disqualified) >= LEAD_SCORE_MIN_OUTCOMES;
}

export function isLeadScorable(status: LeadStatus) {
  return status !== 'CONVERTED' && status !== 'DISQUALIFIED';
}

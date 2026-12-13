import { z } from 'zod';
import { crmRevisionInputSchema } from './crm';
import { salesSignalSchema } from './sales-recommendations';

export const dealRiskLevelSchema = z.enum(['LOW', 'MEDIUM', 'HIGH']);
export const DEAL_RISK_LABELS = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
} as const;
const riskSignals = z
  .array(salesSignalSchema)
  .max(salesSignalSchema.options.length);
export const dealRiskAssessmentSchema = crmRevisionInputSchema.extend({
  asOf: z.iso.date(),
  level: dealRiskLevelSchema,
  includesTasks: z.boolean(),
  signals: riskSignals,
});
export const dealRiskResponseSchema = z.strictObject({
  assessment: dealRiskAssessmentSchema.nullable(),
  canPrioritize: z.boolean(),
});
export const prioritizedDealRiskSchema = z.strictObject({
  assessment: dealRiskAssessmentSchema,
});
export type DealRiskAssessment = z.infer<typeof dealRiskAssessmentSchema>;

export function sameDealRiskEvidence(
  left: DealRiskAssessment,
  right: DealRiskAssessment,
) {
  return (
    left.revision === right.revision &&
    left.asOf === right.asOf &&
    left.includesTasks === right.includesTasks &&
    left.signals.length === right.signals.length &&
    left.signals.every((signal) => right.signals.includes(signal))
  );
}

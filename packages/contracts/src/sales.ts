import { z } from 'zod';
import { crmRevisionInputSchema } from './crm';
import {
  DEAL_CURRENCIES,
  dealAmountSchema,
  dealStageKindSchema,
} from './deals';

export const salesReportQuerySchema = z.strictObject({
  month: z
    .string()
    .regex(/^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/, 'Choose a calendar month.'),
  currency: z.enum(DEAL_CURRENCIES),
});
export const salesTargetInputSchema = salesReportQuerySchema.extend({
  amount: dealAmountSchema.refine(
    (amount) => Number(amount) > 0,
    'Enter an amount greater than zero.',
  ),
  revision: crmRevisionInputSchema.shape.revision.nullable(),
});
const targetSchema = z.strictObject({
  amount: dealAmountSchema,
  ...crmRevisionInputSchema.shape,
});
export const salesTargetResultSchema = z.strictObject({ target: targetSchema });

const count = z.number().int().nonnegative();
const total = z.string().regex(/^\d+\.\d{2}$/);
const salesStageReportSchema = z.strictObject({
  id: z.uuid(),
  pipelineId: z.uuid(),
  pipelineName: z.string(),
  stageName: z.string(),
  kind: dealStageKindSchema,
  probability: z.number().int().min(0).max(100),
  count,
  amount: total,
  forecastAmount: total.nullable(),
});
export const salesReportSchema = salesReportQuerySchema.extend({
  wonAmount: total,
  wonCount: count,
  lostCount: count,
  wonWithoutAmount: count,
  winRate: z.number().min(0).max(100).nullable(),
  openAmount: total,
  forecastAmount: total,
  openCount: count,
  openWithoutAmount: count,
  undatedOpenCount: count,
  undatedClosedCount: count,
  target: targetSchema.nullable(),
  stages: z.array(salesStageReportSchema),
});

export type SalesReportQuery = z.infer<typeof salesReportQuerySchema>;
export type SalesTargetInput = z.infer<typeof salesTargetInputSchema>;
export type SalesTarget = z.infer<typeof targetSchema>;
export type SalesStageReport = z.infer<typeof salesStageReportSchema>;
export type SalesReport = z.infer<typeof salesReportSchema>;

import { z } from 'zod';
import {
  crmOwnerFilterSchema,
  crmRecordSummarySchema,
  crmRevisionInputSchema,
} from './crm';
import { organizationDirectoryQuerySchema } from './organizations';

export const MAX_PIPELINES = 20;
export const MAX_PIPELINE_STAGES = 12;
export const DEAL_CURRENCIES = [
  'USD',
  'INR',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'NZD',
  'CHF',
  'SGD',
  'AED',
] as const;
export const dealStageKindSchema = z.enum(['OPEN', 'WON', 'LOST']);
export const DEAL_STAGE_LABELS = {
  OPEN: 'Open',
  WON: 'Won',
  LOST: 'Lost',
} as const;

const name = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'Enter a name.')
    .max(max)
    .regex(/^[^\p{Cc}]*$/u, 'Remove control characters.');
const stageFields = z.strictObject({
  name: name(80),
  kind: dealStageKindSchema,
  probability: z.number().int().min(0).max(100),
});
const stageDraft = stageFields.extend({ id: z.uuid().optional() });

function stageRules(
  stages: z.infer<typeof stageDraft>[],
  context: z.RefinementCtx,
) {
  const ids = stages.flatMap((stage) => (stage.id ? [stage.id] : []));
  const names = stages.map((stage) => stage.name.toLowerCase());
  if (new Set(names).size !== names.length)
    context.addIssue({
      code: 'custom',
      message: 'Use a different name for each stage.',
    });
  if (new Set(ids).size !== ids.length)
    context.addIssue({
      code: 'custom',
      message: 'A stage can only appear once.',
    });
  if (
    !dealStageKindSchema.options.every((kind) =>
      stages.some((stage) => stage.kind === kind),
    )
  )
    context.addIssue({
      code: 'custom',
      message: 'Include at least one open, won and lost stage.',
    });
  for (const stage of stages) {
    if (
      (stage.kind === 'WON' && stage.probability !== 100) ||
      (stage.kind === 'LOST' && stage.probability !== 0)
    )
      context.addIssue({
        code: 'custom',
        message: 'Won stages use 100% probability. Lost stages use 0%.',
      });
  }
}

export const pipelineInputSchema = z.strictObject({
  name: name(100),
  stages: z
    .array(stageFields)
    .min(3)
    .max(MAX_PIPELINE_STAGES)
    .superRefine(stageRules),
});
export const pipelineUpdateSchema = pipelineInputSchema.extend({
  ...crmRevisionInputSchema.shape,
  stages: z
    .array(stageDraft)
    .min(3)
    .max(MAX_PIPELINE_STAGES)
    .superRefine(stageRules),
});
const stageViewSchema = stageFields.extend({
  id: z.uuid(),
  position: z.number().int().nonnegative(),
});
export const pipelineViewSchema = crmRecordSummarySchema.extend({
  ...crmRevisionInputSchema.shape,
  stages: z.array(stageViewSchema),
});
export const pipelineResultSchema = z.strictObject({
  pipeline: pipelineViewSchema,
});
export const pipelineListSchema = z.strictObject({
  pipelines: z.array(pipelineViewSchema),
});

export const STARTER_PIPELINE = {
  name: 'Sales',
  stages: [
    { name: 'New opportunity', kind: 'OPEN', probability: 10 },
    { name: 'Qualified', kind: 'OPEN', probability: 30 },
    { name: 'Proposal', kind: 'OPEN', probability: 60 },
    { name: 'Won', kind: 'WON', probability: 100 },
    { name: 'Lost', kind: 'LOST', probability: 0 },
  ],
} satisfies z.infer<typeof pipelineInputSchema>;

export const dealAmountSchema = z
  .string()
  .regex(
    /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/,
    'Enter a nonnegative amount with up to two decimal places.',
  );
const dealFields = z.strictObject({
  name: name(140),
  amount: dealAmountSchema.nullable(),
  currency: z.enum(DEAL_CURRENCIES),
  expectedCloseDate: z.iso.date().nullable(),
  contactId: z.uuid().nullable(),
  companyId: z.uuid().nullable(),
});
const location = z.strictObject({ pipelineId: z.uuid(), stageId: z.uuid() });
export const dealInputSchema = dealFields.extend({
  ...location.shape,
  amount: dealFields.shape.amount.default(null),
  currency: dealFields.shape.currency.default('USD'),
  expectedCloseDate: dealFields.shape.expectedCloseDate.default(null),
  contactId: dealFields.shape.contactId.default(null),
  companyId: dealFields.shape.companyId.default(null),
});
export const dealUpdateSchema = dealFields
  .partial()
  .extend(crmRevisionInputSchema.shape);
export const dealMoveSchema = location.extend(crmRevisionInputSchema.shape);
export const dealViewSchema = dealFields
  .omit({ contactId: true, companyId: true })
  .extend({
    ...crmRevisionInputSchema.shape,
    id: z.uuid(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    closedAt: z.iso.datetime().nullable(),
    pipeline: crmRecordSummarySchema,
    stage: stageViewSchema,
    contact: crmRecordSummarySchema.nullable(),
    company: crmRecordSummarySchema.nullable(),
    owner: crmRecordSummarySchema.nullable(),
  });
export const dealResultSchema = z.strictObject({ deal: dealViewSchema });
export const dealListSchema = z.strictObject({
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
  deals: z.array(dealViewSchema),
});
export const dealQuerySchema = organizationDirectoryQuerySchema
  .extend({
    pipelineId: z.uuid().optional(),
    stageId: z.uuid().optional(),
    owner: crmOwnerFilterSchema.optional(),
  })
  .refine((query) => !query.stageId || query.pipelineId, {
    path: ['pipelineId'],
    message: 'Choose a pipeline for this stage.',
  });
export type PipelineInput = z.infer<typeof pipelineInputSchema>;
export type PipelineUpdate = z.infer<typeof pipelineUpdateSchema>;
export type PipelineView = z.infer<typeof pipelineViewSchema>;
export type StageView = z.infer<typeof stageViewSchema>;
export type DealView = z.infer<typeof dealViewSchema>;
export type DealQuery = z.infer<typeof dealQuerySchema>;
export type DealInput = z.infer<typeof dealInputSchema>;
export type DealUpdate = z.infer<typeof dealUpdateSchema>;
export type DealMove = z.infer<typeof dealMoveSchema>;

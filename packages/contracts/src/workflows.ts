import { z } from 'zod';
import { crmRevisionInputSchema, editableLeadStatusSchema } from './crm';
import { dealStageKindSchema } from './deals';
import { webhookTargetKeySchema } from './integrations';

export const MAX_WORKFLOWS = 50;
export const MAX_WORKFLOW_ACTIONS = 5;
export const MAX_WORKFLOW_DELAY_MINUTES = 10080;
export const WORKFLOW_TRIGGER_LABELS = {
  LEAD_CREATED: 'Lead created',
  LEAD_STATUS_CHANGED: 'Lead status changed',
  DEAL_MOVED: 'Deal stage changed',
  SCHEDULED: 'Scheduled lead',
} as const;
const plain = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}]+$/u);
const triggerSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('LEAD_CREATED'),
    status: editableLeadStatusSchema.nullable(),
  }),
  z.strictObject({
    kind: z.literal('LEAD_STATUS_CHANGED'),
    status: editableLeadStatusSchema.nullable(),
  }),
  z.strictObject({
    kind: z.literal('DEAL_MOVED'),
    stageKind: dealStageKindSchema.nullable(),
  }),
  z.strictObject({
    kind: z.literal('SCHEDULED'),
    leadId: z.uuid('Choose a lead.'),
    at: z.iso.datetime(),
    status: editableLeadStatusSchema.nullable(),
  }),
]);
const actionSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('SEND_WEBHOOK'),
    targetKey: webhookTargetKeySchema,
  }),
  z.strictObject({
    kind: z.literal('ASSIGN_LEAD'),
    membershipId: z.uuid('Choose who to assign the lead to.'),
  }),
  z.strictObject({
    kind: z.literal('CREATE_TASK'),
    title: plain(140),
    dueInDays: z.number().int().min(0).max(365),
  }),
]);
export const workflowDefinitionSchema = z
  .strictObject({
    trigger: triggerSchema,
    actions: z.array(actionSchema).min(1).max(MAX_WORKFLOW_ACTIONS),
    requireApproval: z.boolean(),
    delayMinutes: z.number().int().min(0).max(MAX_WORKFLOW_DELAY_MINUTES),
  })
  .superRefine(({ trigger, actions }, ctx) => {
    const assignments = actions.filter(
      (action) => action.kind === 'ASSIGN_LEAD',
    ).length;
    if (assignments > 1 || (trigger.kind === 'DEAL_MOVED' && assignments > 0))
      ctx.addIssue({
        code: 'custom',
        path: ['actions'],
        message: 'Use one assignment action on a lead workflow.',
      });
  });
export const workflowInputSchema = z.strictObject({
  name: plain(120),
  definition: workflowDefinitionSchema,
});
export const MAX_WORKFLOW_QUESTION_LENGTH = 500;
export const aiWorkflowRequestSchema = z.strictObject({
  query: plain(MAX_WORKFLOW_QUESTION_LENGTH),
});
export const aiWorkflowAccessSchema = z.strictObject({
  available: z.boolean(),
});
export const aiWorkflowDraftSchema = z.strictObject({
  draft: workflowInputSchema,
});
export const workflowUpdateSchema = workflowInputSchema.extend(
  crmRevisionInputSchema.shape,
);
export const workflowStateSchema = crmRevisionInputSchema.extend({
  enabled: z.boolean(),
});
const workflowViewSchema = workflowInputSchema.extend({
  ...crmRevisionInputSchema.shape,
  id: z.uuid(),
  enabled: z.boolean(),
});
export const workflowResultSchema = z.strictObject({
  workflow: workflowViewSchema,
});
export const workflowListSchema = z.strictObject({
  workflows: z.array(workflowViewSchema).max(MAX_WORKFLOWS),
});

export const WORKFLOW_RUN_LABELS = {
  QUEUED: 'Queued',
  AWAITING_APPROVAL: 'Awaiting approval',
  SUCCEEDED: 'Succeeded',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  SKIPPED: 'Skipped',
} as const;
const workflowRunStatusSchema = z.enum([
  'QUEUED',
  'AWAITING_APPROVAL',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'SKIPPED',
]);
const workflowRunErrorSchema = z.enum([
  'PLAN_REQUIRED',
  'WEBHOOK_UNAVAILABLE',
  'ACCESS_CHANGED',
  'RECORD_UNAVAILABLE',
  'ASSIGNEE_UNAVAILABLE',
  'RETRY_LIMIT',
  'CONDITION_UNMET',
]);
const workflowRunSchema = z.strictObject({
  id: z.uuid(),
  status: workflowRunStatusSchema,
  attempts: z.number().int().nonnegative(),
  availableAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  error: workflowRunErrorSchema.nullable(),
  record: z
    .strictObject({ kind: z.enum(['lead', 'deal']), id: z.uuid() })
    .nullable(),
  currentRevision: z.boolean(),
});
export const workflowRunsQuerySchema = z.strictObject({
  cursor: z.uuid().optional(),
});
export const workflowRunsSchema = z.strictObject({
  runs: z.array(workflowRunSchema),
  nextCursor: z.uuid().nullable(),
});
export const workflowCommandSchema = z.strictObject({});
export type WorkflowDefinition = z.infer<typeof workflowDefinitionSchema>;
export type WorkflowInput = z.infer<typeof workflowInputSchema>;
export type WorkflowUpdate = z.infer<typeof workflowUpdateSchema>;
export type WorkflowState = z.infer<typeof workflowStateSchema>;
export type WorkflowView = z.infer<typeof workflowViewSchema>;
export type WorkflowRunView = z.infer<typeof workflowRunSchema>;
export type WorkflowTrigger = z.infer<typeof triggerSchema>;

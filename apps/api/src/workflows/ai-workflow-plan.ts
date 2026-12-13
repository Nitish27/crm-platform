import {
  MAX_WORKFLOW_ACTIONS,
  MAX_WORKFLOW_DELAY_MINUTES,
  dealStageKindSchema,
  editableLeadStatusSchema,
  workflowInputSchema,
  type PermissionKey,
  type WorkflowDefinition,
} from '@crm/contracts';
import { z } from 'zod';
import { SafeProblem } from '../common/safe-problem.js';
import {
  WORKFLOW_ACTION_GRANTS,
  WORKFLOW_EDITOR_GRANTS,
  WORKFLOW_TRIGGER_GRANTS,
} from './workflow-access.js';

const triggers = ['LEAD_CREATED', 'LEAD_STATUS_CHANGED', 'DEAL_MOVED'] as const;
const actionKinds = ['CREATE_TASK', 'ASSIGN_TO_ME'] as const;
const permittedActions = {
  CREATE_TASK: WORKFLOW_ACTION_GRANTS.CREATE_TASK,
  ASSIGN_TO_ME: WORKFLOW_ACTION_GRANTS.ASSIGN_LEAD,
};
const maxDueInDays = 365;
const actionSchema = z.strictObject({
  kind: z.enum(actionKinds),
  title: z.string().max(140).nullable(),
  dueInDays: z.number().int().min(0).max(maxDueInDays).nullable(),
});
export const aiWorkflowPlanSchema = z.strictObject({
  name: z.string().max(120).nullable(),
  trigger: z.enum(triggers).nullable(),
  leadStatus: editableLeadStatusSchema.nullable(),
  dealStage: dealStageKindSchema.nullable(),
  delayMinutes: z.number().int().min(0).max(MAX_WORKFLOW_DELAY_MINUTES),
  actions: z.array(actionSchema).max(MAX_WORKFLOW_ACTIONS),
});

export function draftingOptions(permissions: PermissionKey[]) {
  const has = (grants: readonly PermissionKey[]) =>
    grants.every((grant) => permissions.includes(grant));
  const actions = actionKinds.filter((kind) => has(permittedActions[kind]));
  const allowedTriggers = triggers.filter(
    (kind) =>
      has(WORKFLOW_TRIGGER_GRANTS[kind]) &&
      (kind === 'DEAL_MOVED'
        ? actions.includes('CREATE_TASK')
        : actions.length > 0),
  );
  return has(WORKFLOW_EDITOR_GRANTS) && allowedTriggers.length
    ? {
        allowedTriggers,
        allowedActions: actions.filter(
          (kind) =>
            kind !== 'ASSIGN_TO_ME' ||
            allowedTriggers.some((trigger) => trigger !== 'DEAL_MOVED'),
        ),
      }
    : null;
}

export const invalidWorkflowPlan = () =>
  new SafeProblem(
    'AI_WORKFLOW_GENERATION_FAILED',
    502,
    'The workflow draft could not be generated. Try rephrasing your request or use the workflow editor.',
  );

export function presentWorkflowPlan(
  plan: z.infer<typeof aiWorkflowPlanSchema>,
  membershipId: string,
) {
  if (plan.trigger === null)
    throw new SafeProblem(
      'AI_WORKFLOW_UNSUPPORTED',
      422,
      'Try a lead or deal event with a follow-up task or a lead assignment to yourself.',
    );
  const deals = plan.trigger === 'DEAL_MOVED';
  if (deals ? plan.leadStatus !== null : plan.dealStage !== null)
    throw invalidWorkflowPlan();
  const actions = plan.actions.map(
    (action): WorkflowDefinition['actions'][number] => {
      if (
        action.kind === 'ASSIGN_TO_ME' &&
        action.title === null &&
        action.dueInDays === null
      )
        return { kind: 'ASSIGN_LEAD', membershipId };
      if (
        action.kind === 'CREATE_TASK' &&
        action.title !== null &&
        action.dueInDays !== null
      )
        return {
          kind: 'CREATE_TASK',
          title: action.title,
          dueInDays: action.dueInDays,
        };
      throw invalidWorkflowPlan();
    },
  );
  const result = workflowInputSchema.safeParse({
    name: plan.name,
    definition: {
      trigger:
        plan.trigger === 'DEAL_MOVED'
          ? { kind: plan.trigger, stageKind: plan.dealStage }
          : { kind: plan.trigger, status: plan.leadStatus },
      delayMinutes: plan.delayMinutes,
      actions,
      requireApproval: true,
    },
  });
  if (!result.success) throw invalidWorkflowPlan();
  return result.data;
}

export function workflowProviderSchema(
  options: NonNullable<ReturnType<typeof draftingOptions>>,
) {
  const nullableEnum = (values: readonly string[]) => ({
    type: ['string', 'null'],
    enum: [...values, null],
  });
  return {
    type: 'object',
    properties: {
      name: { type: ['string', 'null'] },
      trigger: nullableEnum(options.allowedTriggers),
      leadStatus: nullableEnum(editableLeadStatusSchema.options),
      dealStage: nullableEnum(dealStageKindSchema.options),
      delayMinutes: { type: 'integer' },
      actions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: options.allowedActions },
            title: { type: ['string', 'null'] },
            dueInDays: { type: ['integer', 'null'] },
          },
          required: ['kind', 'title', 'dueInDays'],
          additionalProperties: false,
        },
      },
    },
    required: [
      'name',
      'trigger',
      'leadStatus',
      'dealStage',
      'delayMinutes',
      'actions',
    ],
    additionalProperties: false,
  };
}

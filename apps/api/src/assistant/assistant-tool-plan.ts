import {
  MAX_ASSISTANT_TOOLS,
  REPORT_DAY_OPTIONS,
  REPORT_KINDS,
  assistantRecordFilterSchema,
  canReadReport,
  reportFilterSchema,
  type AssistantRecordFilter,
  type PermissionKey,
  type ReportFilter,
} from '@crm/contracts';
import { z } from 'zod';
import { CollaborationError } from '../authorization/collaboration-error.js';
import { SafeProblem } from '../common/safe-problem.js';
import { readableDirectoryKinds } from '../directory/directory-policy.js';

const tools = ['find_records', 'run_report'] as const;
const step = z.strictObject({
  tool: z.enum(tools),
  recordKind: assistantRecordFilterSchema.shape.kind.nullable(),
  keywords: assistantRecordFilterSchema.shape.keywords,
  owner: assistantRecordFilterSchema.shape.owner,
  reportKind: reportFilterSchema.shape.kind.nullable(),
  days: reportFilterSchema.shape.days.nullable(),
});
export const assistantPlanSchema = z.strictObject({
  steps: z.array(step).max(MAX_ASSISTANT_TOOLS),
});

export function assistantCapabilities(permissions: PermissionKey[]) {
  return {
    recordKinds: readableDirectoryKinds(permissions),
    reportKinds: REPORT_KINDS.filter((kind) =>
      canReadReport(permissions, kind),
    ),
  };
}
type Capabilities = ReturnType<typeof assistantCapabilities>;
export type AssistantToolCall =
  | { tool: 'find_records'; filter: AssistantRecordFilter }
  | { tool: 'run_report'; filter: ReportFilter };

export const invalidAssistantPlan = () =>
  new SafeProblem(
    'AI_ASSISTANT_GENERATION_FAILED',
    502,
    'The assistant could not plan this request. Try a simpler CRM question.',
  );
const comparable = (value: string) => value.toLowerCase().replace(/\s+/g, ' ');

export function assistantToolCalls(
  plan: z.infer<typeof assistantPlanSchema>,
  query: string,
) {
  if (!plan.steps.length)
    throw new SafeProblem(
      'AI_ASSISTANT_UNSUPPORTED',
      422,
      'Try asking the assistant to find CRM records or run a workspace report.',
    );
  const calls = plan.steps.map((entry): AssistantToolCall => {
    if (entry.tool === 'find_records') {
      if (
        !entry.recordKind ||
        entry.reportKind !== null ||
        entry.days !== null ||
        (entry.keywords &&
          !comparable(query).includes(comparable(entry.keywords)))
      )
        throw invalidAssistantPlan();
      return {
        tool: entry.tool,
        filter: {
          kind: entry.recordKind,
          keywords: entry.keywords,
          owner: entry.owner,
        },
      };
    }
    if (
      !entry.reportKind ||
      entry.days === null ||
      entry.recordKind !== null ||
      entry.keywords !== null ||
      entry.owner !== null
    )
      throw invalidAssistantPlan();
    return {
      tool: entry.tool,
      filter: { kind: entry.reportKind, days: entry.days },
    };
  });
  if (new Set(calls.map((call) => JSON.stringify(call))).size !== calls.length)
    throw invalidAssistantPlan();
  return calls;
}

export function requireAssistantTools(
  calls: AssistantToolCall[],
  capabilities: Capabilities,
) {
  for (const entry of calls) {
    const permitted =
      entry.tool === 'find_records'
        ? capabilities.recordKinds.includes(entry.filter.kind)
        : capabilities.reportKinds.includes(entry.filter.kind);
    if (!permitted) throw new CollaborationError('FORBIDDEN');
  }
}

export function assistantProviderSchema(available: Capabilities) {
  const nullable = (choices: readonly string[]) => ({
    type: ['string', 'null'],
    enum: [...choices, null],
  });
  const allowedTools = [
    ...(available.recordKinds.length ? ['find_records'] : []),
    ...(available.reportKinds.length ? ['run_report'] : []),
  ];
  return {
    type: 'object',
    properties: {
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            tool: { type: 'string', enum: allowedTools },
            recordKind: nullable(available.recordKinds),
            keywords: { type: ['string', 'null'] },
            owner: nullable(['mine', 'unassigned']),
            reportKind: nullable(available.reportKinds),
            days: {
              type: ['integer', 'null'],
              enum: [...REPORT_DAY_OPTIONS, null],
            },
          },
          required: [
            'tool',
            'recordKind',
            'keywords',
            'owner',
            'reportKind',
            'days',
          ],
          additionalProperties: false,
        },
      },
    },
    required: ['steps'],
    additionalProperties: false,
  };
}

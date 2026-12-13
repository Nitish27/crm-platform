import {
  workflowDefinitionSchema,
  type WorkflowDefinition,
} from '@crm/contracts';
import type { Prisma, Workflow } from '../generated/prisma/client.js';

export function workflowRun(
  workflow: Pick<Workflow, 'id' | 'organizationId' | 'revision'>,
  recordKind: 'lead' | 'deal',
  recordId: string,
  sourceKey: string,
  at: Date,
  definition: WorkflowDefinition,
): Prisma.WorkflowRunCreateManyInput {
  return {
    organizationId: workflow.organizationId,
    workflowId: workflow.id,
    workflowRevision: workflow.revision,
    recordKind,
    recordId,
    sourceKey,
    availableAt: new Date(at.getTime() + definition.delayMinutes * 60_000),
  };
}

type Trigger = WorkflowDefinition['trigger'];
type Event =
  | {
      kind: 'LEAD_CREATED' | 'LEAD_STATUS_CHANGED';
      status: Extract<Trigger, { kind: 'LEAD_CREATED' }>['status'];
    }
  | {
      kind: 'DEAL_MOVED';
      stageKind: Extract<Trigger, { kind: 'DEAL_MOVED' }>['stageKind'];
    };

// The originating mutation holds the workspace lock while recording the event.
export async function enqueueWorkflows(
  tx: Prisma.TransactionClient,
  organizationId: string,
  record: { id: string; revision: number },
  event: Event,
) {
  const rules = await tx.workflow.findMany({
    where: { organizationId, trigger: event.kind, enabled: true },
  });
  const now = new Date();
  const runs = rules.flatMap((rule) => {
    const parsed = workflowDefinitionSchema.safeParse(rule.definition);
    if (!parsed.success) return [];
    const { trigger } = parsed.data;
    if (trigger.kind !== event.kind) return [];
    if (trigger.kind === 'DEAL_MOVED') {
      if (
        event.kind !== 'DEAL_MOVED' ||
        (trigger.stageKind && trigger.stageKind !== event.stageKind)
      )
        return [];
    } else if (
      'status' in event &&
      trigger.status &&
      trigger.status !== event.status
    ) {
      return [];
    }
    return [
      workflowRun(
        rule,
        event.kind === 'DEAL_MOVED' ? 'deal' : 'lead',
        record.id,
        `${event.kind}:${record.id}:${record.revision}`,
        now,
        parsed.data,
      ),
    ];
  });
  if (runs.length)
    await tx.workflowRun.createMany({ data: runs, skipDuplicates: true });
}

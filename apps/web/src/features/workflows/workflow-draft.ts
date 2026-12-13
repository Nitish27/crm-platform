import type { WorkflowDefinition } from '@crm/contracts';

export type WorkflowAction = WorkflowDefinition['actions'][number];
export type ActionDraft = { id: string; action: WorkflowAction };
export const taskAction = (): WorkflowAction => ({
  kind: 'CREATE_TASK',
  title: '',
  dueInDays: 1,
});

import { MAX_WORKFLOW_ACTIONS } from '@crm/contracts';
import { useQuery } from '@tanstack/react-query';
import { Button, Label } from '@crm/ui';
import { AuthField } from '../auth/auth-field';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { WorkflowMemberPicker } from './workflow-picker';
import { webhookTargetsOptions } from '../integrations/integrations-api';
import {
  taskAction,
  type ActionDraft,
  type WorkflowAction,
} from './workflow-draft';

export function WorkflowActions({
  context,
  actions,
  onChange,
  deals,
}: {
  context: CollaborationContext;
  actions: ActionDraft[];
  onChange: (actions: ActionDraft[]) => void;
  deals: boolean;
}) {
  const canAssign =
    !deals && context.access.permissions.includes('members.read');
  const assigned = actions.some(({ action }) => action.kind === 'ASSIGN_LEAD');
  const webhooks = useQuery(webhookTargetsOptions(context));
  const targets = webhooks.data?.targets ?? [];
  function move(index: number, offset: number) {
    const ordered = [...actions];
    [ordered[index], ordered[index + offset]] = [
      ordered[index + offset]!,
      ordered[index]!,
    ];
    onChange(ordered);
  }
  return (
    <fieldset className="workflow-panel">
      <legend>Actions</legend>
      <p>Actions run in order. Tasks go to the record’s eligible owner.</p>
      <ol className="workflow-action-list">
        {actions.map(({ id, action }, index) => {
          const field = 'workflow-' + id;
          const update = (action: WorkflowAction) =>
            onChange(
              actions.map((draft) =>
                draft.id === id ? { id, action } : draft,
              ),
            );
          return (
            <li className="workflow-action" key={id}>
              <div className="workflow-field">
                <Label htmlFor={field + '-kind'}>Action {index + 1}</Label>
                <select
                  id={field + '-kind'}
                  className="ui-input"
                  value={action.kind}
                  onChange={(event) => {
                    switch (event.currentTarget.value) {
                      case 'ASSIGN_LEAD':
                        update({ kind: 'ASSIGN_LEAD', membershipId: '' });
                        break;
                      case 'SEND_WEBHOOK':
                        update({
                          kind: 'SEND_WEBHOOK',
                          targetKey: targets[0]?.key ?? '',
                        });
                        break;
                      default:
                        update(taskAction());
                    }
                  }}
                >
                  <option value="CREATE_TASK">Create follow-up task</option>
                  <option
                    value="ASSIGN_LEAD"
                    disabled={
                      !canAssign || (assigned && action.kind !== 'ASSIGN_LEAD')
                    }
                  >
                    Assign lead
                  </option>
                  <option
                    value="SEND_WEBHOOK"
                    disabled={!targets.length && action.kind !== 'SEND_WEBHOOK'}
                  >
                    Send webhook
                  </option>
                </select>
              </div>
              {action.kind === 'ASSIGN_LEAD' ? (
                <WorkflowMemberPicker
                  context={context}
                  id={field + '-member'}
                  value={action.membershipId}
                  onChange={(membershipId) =>
                    update({ ...action, membershipId })
                  }
                />
              ) : action.kind === 'SEND_WEBHOOK' ? (
                <div className="workflow-field">
                  <Label htmlFor={field + '-webhook'}>
                    Webhook destination
                  </Label>
                  <select
                    id={field + '-webhook'}
                    className="ui-input"
                    required
                    value={action.targetKey}
                    onChange={(event) =>
                      update({
                        ...action,
                        targetKey: event.currentTarget.value,
                      })
                    }
                  >
                    <option value="">Choose a destination</option>
                    {action.targetKey &&
                      !targets.some(({ key }) => key === action.targetKey) && (
                        <option value={action.targetKey}>
                          Destination unavailable
                        </option>
                      )}
                    {targets.map(({ key, label }) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="workflow-grid">
                  <AuthField
                    id={field + '-title'}
                    label="Task title"
                    required
                    maxLength={140}
                    value={action.title}
                    onChange={(event) =>
                      update({ ...action, title: event.currentTarget.value })
                    }
                  />
                  <AuthField
                    id={field + '-due'}
                    label="Due in days"
                    type="number"
                    min={0}
                    max={365}
                    required
                    value={
                      Number.isNaN(action.dueInDays) ? '' : action.dueInDays
                    }
                    onChange={(event) =>
                      update({
                        ...action,
                        dueInDays: event.currentTarget.valueAsNumber,
                      })
                    }
                  />
                </div>
              )}
              <div className="workflow-inline">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={index === 0}
                  aria-label={`Move action ${index + 1} up`}
                  onClick={() => move(index, -1)}
                >
                  Move up
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={index === actions.length - 1}
                  aria-label={`Move action ${index + 1} down`}
                  onClick={() => move(index, 1)}
                >
                  Move down
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={actions.length === 1}
                  aria-label={`Remove action ${index + 1}`}
                  onClick={() =>
                    onChange(actions.filter((draft) => draft.id !== id))
                  }
                >
                  Remove
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <Button
        type="button"
        variant="secondary"
        disabled={actions.length >= MAX_WORKFLOW_ACTIONS}
        onClick={() =>
          onChange([
            ...actions,
            { id: crypto.randomUUID(), action: taskAction() },
          ])
        }
      >
        Add action
      </Button>
    </fieldset>
  );
}

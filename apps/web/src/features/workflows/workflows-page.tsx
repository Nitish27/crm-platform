import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Link,
  useNavigate,
  useParams,
  useSearch,
} from '@tanstack/react-router';
import {
  WORKFLOW_TRIGGER_LABELS,
  DEAL_STAGE_LABELS,
  LEAD_STATUS_LABELS,
  type WorkflowView,
  type WorkflowInput,
} from '@crm/contracts';
import { Button, StatusMessage, toast } from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AuthFeedback } from '../auth/auth-feedback';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { membersOptions } from '../collaboration/queries';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { useRegionalFormat } from '../settings/use-regional-format';
import { WorkflowEditor } from './workflow-editor';
import { AiWorkflowForm } from './ai-workflow-form';
import { WorkflowRuns } from './workflow-runs';
import {
  aiWorkflowAccessOptions,
  setWorkflowState,
  workflowDetailOptions,
  workflowOptions,
} from './workflows-api';
import './workflows.css';

export function WorkflowsPage() {
  return (
    <CollaborationAccess permission="workflows.read">
      {(context) => <WorkflowList context={context} />}
    </CollaborationAccess>
  );
}

function WorkflowList({ context }: { context: CollaborationContext }) {
  const result = useQuery(workflowOptions(context));
  const canManage = context.access.permissions.includes('workflows.manage');
  const ai = useQuery({
    ...aiWorkflowAccessOptions(context),
    enabled: canManage,
  });
  return (
    <div className="collaboration-page workflow-page">
      <PageHeader
        title="Workflows"
        description="Automate assignments and follow-up tasks in this workspace."
        actions={
          canManage && (
            <>
              {ai.data?.available && (
                <Button variant="secondary" asChild>
                  <Link to="/workflows/new" search={{ mode: 'ai' }}>
                    Draft with AI
                  </Link>
                </Button>
              )}
              <Button asChild>
                <Link to="/workflows/new">Create workflow</Link>
              </Button>
            </>
          )
        }
      />
      {result.isPending && <PageSkeleton />}
      {result.isError && (
        <StatusMessage
          tone="error"
          title="Unable to load workflows"
          action={
            <Button onClick={() => void result.refetch()}>Try again</Button>
          }
        >
          {result.error.message}
        </StatusMessage>
      )}
      {result.isSuccess &&
        (result.data.workflows.length ? (
          <ul className="workflow-list">
            {result.data.workflows.map((workflow) => (
              <li className="workflow-card" key={workflow.id}>
                <div>
                  <h2>
                    <Link
                      to="/workflows/$workflowId"
                      params={{ workflowId: workflow.id }}
                    >
                      {workflow.name}
                    </Link>
                  </h2>
                  <p>
                    {WORKFLOW_TRIGGER_LABELS[workflow.definition.trigger.kind]}
                  </p>
                </div>
                <span>{workflow.enabled ? 'Enabled' : 'Paused'}</span>
              </li>
            ))}
          </ul>
        ) : (
          <StatusMessage title="No workflows yet">
            Create a workflow to automate a lead or deal follow-up.
          </StatusMessage>
        ))}
    </div>
  );
}

export function NewWorkflowPage() {
  const { mode } = useSearch({ from: '/workflows/new' });
  return (
    <CollaborationAccess permission="workflows.manage">
      {(context) => (
        <NewWorkflow
          key={mode ?? 'manual'}
          context={context}
          ai={mode === 'ai'}
        />
      )}
    </CollaborationAccess>
  );
}

function NewWorkflow({
  context,
  ai,
}: {
  context: CollaborationContext;
  ai: boolean;
}) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<WorkflowInput>();
  const access = useQuery({ ...aiWorkflowAccessOptions(context), enabled: ai });
  useEffect(() => {
    if (draft) document.querySelector<HTMLElement>('#main h1')?.focus();
  }, [draft]);
  return (
    <div className="collaboration-page workflow-page">
      <PageHeader
        title={
          draft
            ? 'Review workflow draft'
            : ai
              ? 'Draft a workflow with AI'
              : 'New workflow'
        }
        description={
          draft
            ? 'Review the generated settings. Saving creates a paused workflow.'
            : ai
              ? 'Describe a CRM event and the follow-up it should trigger.'
              : 'Choose a trigger and the actions it should run.'
        }
      />
      {!ai || draft ? (
        <WorkflowEditor
          context={context}
          draft={draft}
          onSave={({ id }) =>
            void navigate({
              to: '/workflows/$workflowId',
              params: { workflowId: id },
            })
          }
          onCancel={() => void navigate({ to: '/workflows' })}
        />
      ) : access.isPending ? (
        <PageSkeleton />
      ) : access.data?.available ? (
        <AiWorkflowForm context={context} onDraft={setDraft} />
      ) : (
        <StatusMessage
          title="AI drafting unavailable"
          action={
            <Button asChild>
              <Link to="/workflows/new" search={{}}>
                Create manually
              </Link>
            </Button>
          }
        >
          {access.error?.message ??
            'Use the workflow editor to choose a trigger and actions.'}
        </StatusMessage>
      )}
    </div>
  );
}

export function WorkflowDetailsPage() {
  const { workflowId } = useParams({ from: '/workflows/$workflowId' });
  return (
    <CollaborationAccess permission="workflows.read">
      {(context) => (
        <WorkflowDetails key={workflowId} context={context} id={workflowId} />
      )}
    </CollaborationAccess>
  );
}

function WorkflowDetails({
  context,
  id,
}: {
  context: CollaborationContext;
  id: string;
}) {
  const result = useQuery(workflowDetailOptions(context, id));
  const client = useQueryClient();
  const [draft, setDraft] = useState<WorkflowView | null>(null);
  const state = useMutation({
    mutationFn: (workflow: WorkflowView) =>
      setWorkflowState(context, id, {
        revision: workflow.revision,
        enabled: !workflow.enabled,
      }),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async ({ workflow }) => {
      await refreshCrm(client, context);
      toast.success(workflow.enabled ? 'Workflow enabled' : 'Workflow paused');
    },
  });
  if (draft)
    return (
      <div className="collaboration-page workflow-page">
        <PageHeader title="Edit workflow" description={draft.name} />
        <WorkflowEditor
          context={context}
          original={draft}
          onSave={() => setDraft(null)}
          onCancel={() => setDraft(null)}
        />
      </div>
    );
  if (result.isPending) return <PageSkeleton />;
  if (result.isError)
    return (
      <div className="collaboration-page workflow-page">
        <PageHeader
          title="Workflow"
          description="Workflow details and run history."
        />
        <StatusMessage
          tone="error"
          title="Unable to open this workflow"
          action={
            <Button onClick={() => void result.refetch()}>Try again</Button>
          }
        >
          {result.error.message}
        </StatusMessage>
        <Link to="/workflows">All workflows</Link>
      </div>
    );
  const { workflow } = result.data;
  const canManage = context.access.permissions.includes('workflows.manage');
  return (
    <div className="collaboration-page workflow-page">
      <Link to="/workflows" className="workflow-back">
        All workflows
      </Link>
      <PageHeader
        title={workflow.name}
        description={workflow.enabled ? 'Enabled' : 'Paused'}
        actions={
          canManage && (
            <>
              <Button
                variant="secondary"
                disabled={state.isPending}
                onClick={() => setDraft(workflow)}
              >
                Edit workflow
              </Button>
              <Button
                disabled={state.isPending}
                onClick={() => state.mutate(workflow)}
              >
                {workflow.enabled ? 'Pause workflow' : 'Enable workflow'}
              </Button>
            </>
          )
        }
      />
      {workflow.enabled && canManage && (
        <p className="workflow-note">
          Pausing cancels queued runs and pending approvals.
        </p>
      )}
      <AuthFeedback error={state.error} />
      <WorkflowSummary context={context} workflow={workflow} />
      <WorkflowRuns context={context} id={id} />
    </div>
  );
}

function WorkflowSummary({
  context,
  workflow,
}: {
  context: CollaborationContext;
  workflow: WorkflowView;
}) {
  const format = useRegionalFormat();
  const { definition } = workflow;
  const { trigger } = definition;
  const members = useQuery({
    ...membersOptions(context),
    enabled:
      definition.actions.some(({ kind }) => kind === 'ASSIGN_LEAD') &&
      context.access.permissions.includes('members.read'),
  });
  const condition =
    trigger.kind === 'DEAL_MOVED'
      ? trigger.stageKind
        ? DEAL_STAGE_LABELS[trigger.stageKind]
        : 'Any stage type'
      : trigger.status
        ? LEAD_STATUS_LABELS[trigger.status]
        : 'Any lead status';
  return (
    <section
      className="workflow-summary"
      aria-labelledby="workflow-rule-heading"
    >
      <h2 id="workflow-rule-heading">Workflow rule</h2>
      <dl className="crm-fields">
        <div>
          <dt>Trigger</dt>
          <dd>{WORKFLOW_TRIGGER_LABELS[trigger.kind]}</dd>
          {trigger.kind === 'SCHEDULED' && (
            <dd>
              {format.date(trigger.at)}
              {context.access.permissions.includes('leads.read') && (
                <>
                  {' '}
                  ·{' '}
                  <Link to="/leads/$leadId" params={{ leadId: trigger.leadId }}>
                    Open scheduled lead
                  </Link>
                </>
              )}
            </dd>
          )}
        </div>
        <div>
          <dt>Condition</dt>
          <dd>{condition}</dd>
        </div>
        <div>
          <dt>Delay</dt>
          <dd>
            {definition.delayMinutes
              ? `${definition.delayMinutes} min`
              : 'None'}
          </dd>
        </div>
        <div>
          <dt>Approval</dt>
          <dd>{definition.requireApproval ? 'Required' : 'Automatic'}</dd>
        </div>
      </dl>
      <ol>
        {definition.actions.map((action, index) => (
          <li key={index}>
            {action.kind === 'CREATE_TASK'
              ? `Create task “${action.title}” · due in ${action.dueInDays} days`
              : action.kind === 'SEND_WEBHOOK'
                ? 'Send webhook · ' + action.targetKey
                : 'Assign lead · ' +
                  (members.data?.members.find(
                    ({ id }) => id === action.membershipId,
                  )?.user.name ?? 'Selected workspace member')}
          </li>
        ))}
      </ol>
    </section>
  );
}

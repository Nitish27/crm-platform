import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { WORKFLOW_RUN_LABELS, type WorkflowRunView } from '@crm/contracts';
import { Button, StatusMessage, toast } from '@crm/ui';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { DirectoryPaging } from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { useRegionalFormat } from '../settings/use-regional-format';
import { commandWorkflowRun, workflowRunOptions } from './workflows-api';

const failures: Record<NonNullable<WorkflowRunView['error']>, string> = {
  PLAN_REQUIRED: 'Workflow webhooks require Pro.',
  ACCESS_CHANGED: 'The activating member no longer has the required access.',
  RECORD_UNAVAILABLE: 'The record was removed or the lead was converted.',
  ASSIGNEE_UNAVAILABLE:
    'The configured assignee is no longer a workspace member.',
  WEBHOOK_UNAVAILABLE: 'The configured webhook destination is unavailable.',
  RETRY_LIMIT: 'The run reached its retry limit.',
  CONDITION_UNMET: 'The lead did not meet the scheduled condition.',
};

export function WorkflowRuns({
  context,
  id,
}: {
  context: CollaborationContext;
  id: string;
}) {
  const page = useDirectoryState();
  const format = useRegionalFormat();
  const client = useQueryClient();
  const history = useQuery(workflowRunOptions(context, id, page.cursor));
  const canManage = context.access.permissions.includes('workflows.manage');
  const mutation = useMutation({
    mutationFn: ({
      run,
      command,
    }: {
      run: string;
      command: 'approve' | 'retry';
    }) => commandWorkflowRun(context, id, run, command),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async (_, { command }) => {
      await refreshCrm(client, context);
      toast.success(
        command === 'approve' ? 'Run approved' : 'Run queued for retry',
      );
    },
  });
  return (
    <section className="workflow-runs" aria-labelledby="workflow-history-title">
      <div className="workflow-between">
        <h2 id="workflow-history-title">Run history</h2>
        <Button
          variant="secondary"
          onClick={() => void history.refetch()}
          disabled={history.isFetching}
        >
          Refresh runs
        </Button>
      </div>
      {history.isPending && <p role="status">Loading runs…</p>}
      {history.isError && (
        <StatusMessage tone="error" title="Unable to load runs">
          {history.error.message}
        </StatusMessage>
      )}
      {mutation.error && (
        <StatusMessage tone="error" title="Unable to update this run">
          {mutation.error.message}
        </StatusMessage>
      )}
      {history.isSuccess && (
        <>
          {history.data.runs.length ? (
            <ul className="workflow-list">
              {history.data.runs.map((run) => {
                const command =
                  run.status === 'AWAITING_APPROVAL'
                    ? 'approve'
                    : run.status === 'FAILED'
                      ? 'retry'
                      : null;
                return (
                  <li key={run.id} className="workflow-card">
                    <div>
                      <strong>{WORKFLOW_RUN_LABELS[run.status]}</strong>
                      <p>
                        {run.attempts}{' '}
                        {run.attempts === 1 ? 'attempt' : 'attempts'} ·{' '}
                        {format.date(run.finishedAt ?? run.availableAt)}
                      </p>
                      {run.error && <p>{failures[run.error]}</p>}
                      {run.record?.kind === 'lead' && (
                        <Link
                          to="/leads/$leadId"
                          params={{ leadId: run.record.id }}
                        >
                          Open lead
                        </Link>
                      )}
                      {run.record?.kind === 'deal' && (
                        <Link
                          to="/deals/$dealId"
                          params={{ dealId: run.record.id }}
                        >
                          Open deal
                        </Link>
                      )}
                    </div>
                    {canManage && command && run.currentRevision && (
                      <Button
                        variant="secondary"
                        disabled={mutation.isPending}
                        onClick={() =>
                          mutation.mutate({ run: run.id, command })
                        }
                      >
                        {command === 'approve' ? 'Approve run' : 'Retry run'}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>No runs yet.</p>
          )}
          <DirectoryPaging
            label="Workflow runs"
            state={page}
            nextCursor={history.data.nextCursor}
          />
        </>
      )}
    </section>
  );
}

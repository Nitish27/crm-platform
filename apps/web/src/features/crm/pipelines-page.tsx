import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button, DialogClose, StatusMessage, toast } from '@crm/ui';
import {
  DEAL_STAGE_LABELS,
  MAX_PIPELINES,
  type PipelineView,
} from '@crm/contracts';
import { PageHeader } from '../../app/components/page-header';
import { SettingsLayout } from '../settings/settings-layout';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AuthFeedback } from '../auth/auth-feedback';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { DirectoryError } from '../collaboration/directory-controls';
import { CrmDialog } from './crm-dialog';
import { deletePipeline, pipelinesOptions } from './deals-api';
import { PipelineForm } from './pipeline-form';
import { refreshAfterConflict, refreshCrm } from './queries';

export function PipelinesPage() {
  return (
    <SettingsLayout>
      <CollaborationAccess permission="pipelines.read">
        {(context) => <PipelinesContent context={context} />}
      </CollaborationAccess>
    </SettingsLayout>
  );
}

function PipelinesContent({ context }: { context: CollaborationContext }) {
  const result = useQuery(pipelinesOptions(context));
  const [editing, setEditing] = useState<PipelineView | 'new' | null>(null);
  const [removing, setRemoving] = useState<PipelineView | null>(null);
  const canManage = context.access.permissions.includes('pipelines.manage');
  const canSeeBoard = context.access.permissions.includes('deals.read');
  if (result.isPending) return <PageSkeleton />;
  if (result.isError)
    return (
      <DirectoryError
        error={result.error}
        retry={() => void result.refetch()}
      />
    );
  const { pipelines } = result.data;
  return (
    <div className="collaboration-page crm-page">
      <PageHeader
        title="Pipelines"
        description="Manage the order and outcomes of your sales stages."
        actions={
          canManage && (
            <Button
              id="pipeline-add"
              disabled={pipelines.length >= MAX_PIPELINES}
              onClick={() => setEditing('new')}
            >
              Add pipeline
            </Button>
          )
        }
      />
      {!pipelines.length && (
        <StatusMessage title="No pipelines yet">
          Deals appear on a board after a pipeline is created.
        </StatusMessage>
      )}
      <div className="pipeline-list">
        {pipelines.map((pipeline) => (
          <section
            className="crm-record-panel pipeline-card"
            key={pipeline.id}
            aria-label={pipeline.name}
          >
            <header>
              <h2>{pipeline.name}</h2>
              <div className="pipeline-stage-actions">
                {canSeeBoard && (
                  <Button asChild size="sm" variant="secondary">
                    <Link to="/deals" search={{ pipelineId: pipeline.id }}>
                      View board
                    </Link>
                  </Button>
                )}
                {canManage && (
                  <>
                    <Button
                      id={'pipeline-edit-' + pipeline.id}
                      size="sm"
                      variant="secondary"
                      onClick={() => setEditing(pipeline)}
                    >
                      Edit pipeline
                    </Button>
                    <Button
                      id={'pipeline-delete-' + pipeline.id}
                      size="sm"
                      variant="ghost"
                      onClick={() => setRemoving(pipeline)}
                    >
                      Delete pipeline
                    </Button>
                  </>
                )}
              </div>
            </header>
            <ol>
              {pipeline.stages.map((stage) => (
                <li key={stage.id}>
                  <strong>{stage.name}</strong>{' '}
                  <span>
                    {DEAL_STAGE_LABELS[stage.kind]} · {stage.probability}%
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
      {editing &&
        (editing === 'new' ? (
          <PipelineForm context={context} close={() => setEditing(null)} />
        ) : (
          <PipelineForm
            context={context}
            pipeline={editing}
            close={() => setEditing(null)}
          />
        ))}
      {removing && (
        <RemovePipeline
          context={context}
          pipeline={removing}
          close={() => setRemoving(null)}
        />
      )}
    </div>
  );
}

function RemovePipeline({
  context,
  pipeline,
  close,
}: {
  context: CollaborationContext;
  pipeline: PipelineView;
  close: () => void;
}) {
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: () => deletePipeline(context, pipeline.id, pipeline.revision),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: () => refreshCrm(client, context),
  });
  return (
    <CrmDialog
      title="Delete pipeline?"
      description={`Permanently remove ${pipeline.name} and its stages. Move any deals to another pipeline first.`}
      close={close}
      pending={action.isPending}
      returnFocus={'pipeline-delete-' + pipeline.id}
    >
      <AuthFeedback error={action.error} />
      <div className="dialog-actions">
        <DialogClose asChild>
          <Button variant="secondary" disabled={action.isPending}>
            Cancel
          </Button>
        </DialogClose>
        <Button
          variant="destructive"
          disabled={action.isPending}
          onClick={() =>
            action.mutate(undefined, {
              onSuccess: () => {
                close();
                toast.success('Pipeline deleted');
              },
            })
          }
        >
          {action.isPending ? 'Deleting…' : 'Delete pipeline'}
        </Button>
      </div>
    </CrmDialog>
  );
}

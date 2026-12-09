import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { Button, Label, StatusMessage, toast } from '@crm/ui';
import type { CrmOwnerFilter, DealView, PipelineView } from '@crm/contracts';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AuthFeedback } from '../auth/auth-feedback';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import {
  DirectoryError,
  DirectorySearch,
} from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { DealColumn } from './deal-column';
import { DealForm } from './deal-form';
import { DealMoveDialog } from './deal-move-dialog';
import { moveDeal, pipelinesOptions } from './deals-api';
import { OwnerFilter } from './record-filters';
import { refreshAfterConflict, refreshCrm } from './queries';

export function DealsPage() {
  return (
    <CollaborationAccess permission="deals.read">
      {(context) =>
        context.access.permissions.includes('pipelines.read') ? (
          <DealsContent context={context} />
        ) : (
          <StatusMessage title="Pipeline access required">
            Ask a workspace owner for pipeline access.
          </StatusMessage>
        )
      }
    </CollaborationAccess>
  );
}

function DealsContent({ context }: { context: CollaborationContext }) {
  const { pipelineId } = useSearch({ from: '/deals' });
  const navigate = useNavigate({ from: '/deals' });
  const result = useQuery(pipelinesOptions(context));
  if (result.isPending) return <PageSkeleton />;
  if (result.isError)
    return (
      <DirectoryError
        error={result.error}
        retry={() => void result.refetch()}
      />
    );
  const { pipelines } = result.data;
  const pipeline =
    pipelines.find((entry) => entry.id === pipelineId) ?? pipelines[0];
  return pipeline ? (
    <DealBoard
      key={pipeline.id}
      context={context}
      pipelines={pipelines}
      pipeline={pipeline}
      select={(id) =>
        void navigate({ search: { pipelineId: id }, replace: true })
      }
    />
  ) : (
    <div className="collaboration-page crm-page">
      <PageHeader
        title="Deals"
        description="Track opportunities through a sales pipeline."
      />
      <StatusMessage
        title="No pipelines yet"
        action={
          context.access.permissions.includes('pipelines.manage') && (
            <Button asChild>
              <Link to="/pipelines">Set up a pipeline</Link>
            </Button>
          )
        }
      >
        A pipeline needs at least one open, won and lost stage.
      </StatusMessage>
    </div>
  );
}

function DealBoard({
  context,
  pipelines,
  pipeline,
  select,
}: {
  context: CollaborationContext;
  pipelines: PipelineView[];
  pipeline: PipelineView;
  select: (id: string) => void;
}) {
  const client = useQueryClient();
  const search = useDirectoryState();
  const [owner, setOwner] = useState<CrmOwnerFilter>();
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<DealView | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragged = useRef<DealView | null>(null);
  const canMove = context.access.permissions.includes('deals.update');
  const firstOpen = pipeline.stages.find((stage) => stage.kind === 'OPEN');
  const action = useMutation({
    mutationFn: ({ deal, stageId }: { deal: DealView; stageId: string }) =>
      moveDeal(context, deal.id, {
        pipelineId: pipeline.id,
        stageId,
        revision: deal.revision,
      }),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  const drag = (deal: DealView | null) => {
    dragged.current = deal;
    setDragging(Boolean(deal));
  };

  return (
    <div className="collaboration-page crm-page">
      <PageHeader
        title="Deals"
        description={`Track opportunities in ${context.organizationName}.`}
        actions={
          context.access.permissions.includes('deals.create') &&
          firstOpen && (
            <Button id="crm-add-deal" onClick={() => setAdding(true)}>
              <Plus size={16} aria-hidden="true" /> Add deal
            </Button>
          )
        }
      />
      <div className="crm-directory-filters">
        <div className="crm-filter-field">
          <Label htmlFor="deal-board-pipeline">Pipeline</Label>
          <select
            className="workspace-select"
            id="deal-board-pipeline"
            value={pipeline.id}
            onChange={(event) => select(event.target.value)}
          >
            {pipelines.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </div>
        <OwnerFilter value={owner} change={setOwner} />
      </div>
      <DirectorySearch id="search-deals" label="Search deals" state={search} />
      <AuthFeedback error={action.error} />
      <div
        className="deal-board"
        role="region"
        aria-label={pipeline.name + ' deal board'}
        tabIndex={0}
      >
        {pipeline.stages.map((stage) => (
          <DealColumn
            key={JSON.stringify([stage.id, search.search, owner])}
            context={context}
            pipeline={pipeline}
            stage={stage}
            search={search.search}
            owner={owner}
            canMove={canMove && !action.isPending}
            dragging={dragging}
            drag={drag}
            chooseMove={setMoving}
            drop={() => {
              const deal = dragged.current;
              drag(null);
              if (
                deal &&
                canMove &&
                deal.stage.id !== stage.id &&
                !action.isPending
              )
                action.mutate(
                  { deal, stageId: stage.id },
                  { onSuccess: () => toast.success('Deal moved') },
                );
            }}
          />
        ))}
      </div>
      {adding && firstOpen && (
        <DealForm
          context={context}
          pipeline={pipeline}
          stageId={firstOpen.id}
          close={() => setAdding(false)}
        />
      )}
      {moving && (
        <DealMoveDialog
          context={context}
          deal={moving}
          pipelines={pipelines}
          close={() => setMoving(null)}
          returnFocus={`deal-move-${moving.id}`}
        />
      )}
    </div>
  );
}

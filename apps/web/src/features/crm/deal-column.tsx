import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@crm/ui';
import {
  DEAL_STAGE_LABELS,
  type CrmOwnerFilter,
  type DealView,
  type PipelineView,
  type StageView,
} from '@crm/contracts';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import {
  DirectoryError,
  DirectoryPaging,
} from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { stageDealsOptions } from './deals-api';
import { closeDate, dealValue } from './deal-format';

export function DealColumn({
  context,
  pipeline,
  stage,
  search,
  owner,
  canMove,
  dragging,
  drag,
  drop,
  chooseMove,
}: {
  context: CollaborationContext;
  pipeline: PipelineView;
  stage: StageView;
  search: string;
  owner: CrmOwnerFilter | undefined;
  canMove: boolean;
  dragging: boolean;
  drag: (deal: DealView | null) => void;
  drop: () => void;
  chooseMove: (deal: DealView) => void;
}) {
  const page = useDirectoryState();
  const result = useQuery(
    stageDealsOptions(
      context,
      pipeline.id,
      stage.id,
      search,
      owner,
      page.cursor,
    ),
  );
  return (
    <section
      className="deal-column"
      data-drop-ready={dragging}
      aria-label={stage.name}
      onDragOver={(event) => {
        if (!dragging) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }}
      onDrop={(event) => {
        if (!dragging) return;
        event.preventDefault();
        drop();
      }}
    >
      <header className="deal-column-header">
        <h2>{stage.name}</h2>
        <p>
          {DEAL_STAGE_LABELS[stage.kind]} · {stage.probability}%
        </p>
        {result.data && (
          <span>
            {result.data.total} {result.data.total === 1 ? 'deal' : 'deals'}
          </span>
        )}
      </header>
      {result.isPending ? (
        <p role="status">Loading deals…</p>
      ) : result.isError ? (
        <DirectoryError
          error={result.error}
          retry={() => (page.cursor ? page.first() : void result.refetch())}
        />
      ) : (
        <>
          {result.data.deals.length === 0 ? (
            <p className="deal-empty-column">No deals</p>
          ) : (
            <ul className="deal-cards" aria-label={stage.name + ' deals'}>
              {result.data.deals.map((deal) => (
                <li
                  key={deal.id}
                  className="deal-card"
                  draggable={canMove}
                  onDragStart={(event) => {
                    if (!canMove) return;
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', deal.id);
                    drag(deal);
                  }}
                  onDragEnd={() => drag(null)}
                >
                  <Link to="/deals/$dealId" params={{ dealId: deal.id }}>
                    {deal.name}
                  </Link>
                  <span className="deal-card-value">{dealValue(deal)}</span>
                  {deal.company && <span>{deal.company.name}</span>}
                  {context.access.permissions.includes('members.read') && (
                    <span>{deal.owner?.name ?? 'Unassigned'}</span>
                  )}
                  {deal.expectedCloseDate && (
                    <span>Closes {closeDate(deal.expectedCloseDate)}</span>
                  )}
                  {canMove && (
                    <Button
                      id={`deal-move-${deal.id}`}
                      aria-label={`Move ${deal.name}`}
                      size="sm"
                      variant="secondary"
                      onClick={() => chooseMove(deal)}
                    >
                      Move
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {(result.data.nextCursor || page.page > 1) && (
            <DirectoryPaging
              state={page}
              nextCursor={result.data.nextCursor}
              label={stage.name}
            />
          )}
        </>
      )}
    </section>
  );
}

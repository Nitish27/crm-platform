import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { Button, StatusMessage } from '@crm/ui';
import { DEAL_STAGE_LABELS } from '@crm/contracts';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { DealForm } from './deal-form';
import { DealMoveDialog } from './deal-move-dialog';
import { DealRisk } from './deal-risk';
import { dealOptions, pipelinesOptions } from './deals-api';
import { closeDate, dealValue } from './deal-format';
import { DetailError, RecordDetails } from './record-details';
import { OwnerField } from './record-owner';

export function DealDetailsPage() {
  const { dealId } = useParams({ from: '/deals/$dealId' });
  return (
    <CollaborationAccess permission="deals.read">
      {(context) =>
        context.access.permissions.includes('pipelines.read') ? (
          <DealDetails key={dealId} context={context} id={dealId} />
        ) : (
          <StatusMessage title="Pipeline access required">
            Ask a workspace owner for pipeline access.
          </StatusMessage>
        )
      }
    </CollaborationAccess>
  );
}

function DealDetails({
  context,
  id,
}: {
  context: CollaborationContext;
  id: string;
}) {
  const result = useQuery(dealOptions(context, id));
  const configurations = useQuery(pipelinesOptions(context));
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  if (result.isPending) return <PageSkeleton />;
  if (result.isError)
    return <DetailError kind="deal" retry={() => void result.refetch()} />;
  const { deal } = result.data;
  const pipelines = configurations.data?.pipelines ?? [];
  const pipeline = pipelines.find((item) => item.id === deal.pipeline.id);
  const canMove =
    context.access.permissions.includes('deals.update') && Boolean(pipeline);
  const canSeeContact = context.access.permissions.includes('contacts.read');
  const canSeeCompany = context.access.permissions.includes('companies.read');

  return (
    <RecordDetails
      context={context}
      kind="deal"
      record={deal}
      name={deal.name}
      pipelineId={deal.pipeline.id}
      edit={() => setEditing(true)}
      extraActions={
        canMove && (
          <Button id="crm-move-deal" onClick={() => setMoving(true)}>
            Move deal
          </Button>
        )
      }
    >
      <dl className="crm-fields">
        <div>
          <dt>Pipeline</dt>
          <dd>
            <Link to="/deals" search={{ pipelineId: deal.pipeline.id }}>
              {deal.pipeline.name}
            </Link>
          </dd>
        </div>
        <div>
          <dt>Stage</dt>
          <dd>{deal.stage.name}</dd>
        </div>
        <div>
          <dt>Outcome</dt>
          <dd>{DEAL_STAGE_LABELS[deal.stage.kind]}</dd>
        </div>
        <div>
          <dt>Stage probability</dt>
          <dd>{deal.stage.probability}%</dd>
        </div>
        <div>
          <dt>Value</dt>
          <dd>{dealValue(deal)}</dd>
        </div>
        <div>
          <dt>Expected close date</dt>
          <dd>
            {deal.expectedCloseDate ? closeDate(deal.expectedCloseDate) : '—'}
          </dd>
        </div>
        {deal.stage.kind !== 'OPEN' && (
          <div>
            <dt>Actual close date</dt>
            <dd>{deal.closedAt ? closeDate(deal.closedAt) : 'Unknown'}</dd>
          </div>
        )}
        <OwnerField context={context} owner={deal.owner} />
        {canSeeContact && (
          <div>
            <dt>Contact</dt>
            <dd>
              {deal.contact ? (
                <Link
                  to="/contacts/$contactId"
                  params={{ contactId: deal.contact.id }}
                >
                  {deal.contact.name}
                </Link>
              ) : (
                '—'
              )}
            </dd>
          </div>
        )}
        {canSeeCompany && (
          <div>
            <dt>Company</dt>
            <dd>
              {deal.company ? (
                <Link
                  to="/companies/$companyId"
                  params={{ companyId: deal.company.id }}
                >
                  {deal.company.name}
                </Link>
              ) : (
                '—'
              )}
            </dd>
          </div>
        )}
      </dl>
      {deal.stage.kind === 'OPEN' && (
        <DealRisk
          key={deal.revision}
          context={context}
          id={deal.id}
          revision={deal.revision}
        />
      )}
      {editing && (
        <DealForm
          context={context}
          deal={deal}
          pipeline={pipeline ?? { ...deal.pipeline, stages: [deal.stage] }}
          stageId={deal.stage.id}
          close={() => setEditing(false)}
        />
      )}
      {moving && (
        <DealMoveDialog
          context={context}
          deal={deal}
          pipelines={pipelines}
          returnFocus="crm-move-deal"
          close={() => setMoving(false)}
        />
      )}
    </RecordDetails>
  );
}

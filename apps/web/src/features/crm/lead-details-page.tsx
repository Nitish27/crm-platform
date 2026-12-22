import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { Button } from '@crm/ui';
import { LEAD_STATUS_LABELS } from '@crm/contracts';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { useRegionalFormat } from '../settings/use-regional-format';
import { leadOptions } from './queries';
import { DetailError, RecordDetails } from './record-details';
import { OwnerField } from './record-owner';
import { LeadConversion } from './lead-conversion';
import { LeadScoring } from './lead-scoring';
import { LeadDrawer } from '../leads/lead-drawer';

export function LeadDetailsPage() {
  const { leadId } = useParams({ from: '/leads/$leadId' });
  return (
    <CollaborationAccess permission="leads.read">
      {(context) => <LeadDetails key={leadId} context={context} id={leadId} />}
    </CollaborationAccess>
  );
}

function LeadDetails({
  context,
  id,
}: {
  context: CollaborationContext;
  id: string;
}) {
  const result = useQuery(leadOptions(context, id));
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  const format = useRegionalFormat();
  if (result.isPending) return <PageSkeleton />;
  if (result.isError)
    return <DetailError kind="lead" retry={() => void result.refetch()} />;

  const { lead } = result.data;
  const canConvert =
    lead.status === 'QUALIFIED' &&
    context.access.permissions.includes('leads.convert') &&
    context.access.permissions.includes('contacts.create');

  return (
    <RecordDetails
      context={context}
      kind="lead"
      record={lead}
      name={[lead.firstName, lead.lastName].filter(Boolean).join(' ')}
      edit={() => setEditing(true)}
      locked={lead.status === 'CONVERTED'}
      extraActions={
        canConvert && (
          <Button id="crm-convert-lead" onClick={() => setConverting(true)}>
            Convert lead
          </Button>
        )
      }
    >
      <dl className="crm-fields">
        <div>
          <dt>Lead status</dt>
          <dd>{LEAD_STATUS_LABELS[lead.status]}</dd>
        </div>
        <OwnerField context={context} owner={lead.owner} />
        <div>
          <dt>Source</dt>
          <dd>{lead.source || '—'}</dd>
        </div>
        <div>
          <dt>Email address</dt>
          <dd>{lead.email || '—'}</dd>
        </div>
        <div>
          <dt>Phone number</dt>
          <dd>{lead.phone || '—'}</dd>
        </div>
        <div>
          <dt>Job title</dt>
          <dd>{lead.title || '—'}</dd>
        </div>
        <div>
          <dt>Company name</dt>
          <dd>{lead.companyName || '—'}</dd>
        </div>
        {lead.convertedAt && (
          <div>
            <dt>Converted on</dt>
            <dd>{format.date(lead.convertedAt)}</dd>
          </div>
        )}
        {lead.convertedContact && (
          <div>
            <dt>Converted contact</dt>
            <dd>
              <Link
                to="/contacts/$contactId"
                params={{ contactId: lead.convertedContact.id }}
              >
                {lead.convertedContact.name}
              </Link>
            </dd>
          </div>
        )}
        {lead.convertedCompany && (
          <div>
            <dt>Converted company</dt>
            <dd>
              <Link
                to="/companies/$companyId"
                params={{ companyId: lead.convertedCompany.id }}
              >
                {lead.convertedCompany.name}
              </Link>
            </dd>
          </div>
        )}
      </dl>
      <LeadScoring key={lead.id} context={context} lead={lead} />
      {editing && (
        <LeadDrawer
          context={context}
          lead={lead}
          close={() => setEditing(false)}
        />
      )}
      {converting && (
        <LeadConversion
          context={context}
          lead={lead}
          close={() => setConverting(false)}
        />
      )}
    </RecordDetails>
  );
}

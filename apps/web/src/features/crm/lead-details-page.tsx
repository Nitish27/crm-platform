import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { useRegionalFormat } from '../settings/use-regional-format';
import { leadOptions } from './queries';
import { DetailError, RecordDetails } from './record-details';
import { LeadScoring } from './lead-scoring';
import { LeadDrawer } from '../leads/lead-drawer';
import { leadName } from '../leads/lead-format';
import { LeadHeader } from '../leads/lead-header';
import { LeadHistory } from '../leads/lead-history';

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
  const format = useRegionalFormat();
  if (result.isPending) return <PageSkeleton />;
  if (result.isError)
    return <DetailError kind="lead" retry={() => void result.refetch()} />;

  const { lead } = result.data;

  return (
    <RecordDetails
      context={context}
      kind="lead"
      record={lead}
      name={leadName(lead)}
      edit={() => setEditing(true)}
      locked={lead.status === 'CONVERTED'}
      header={(actions) => (
        <LeadHeader context={context} lead={lead} more={actions} />
      )}
    >
      <dl className="crm-fields">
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
      <LeadHistory
        key={'history-' + lead.id}
        context={context}
        leadId={lead.id}
      />
      {editing && (
        <LeadDrawer
          context={context}
          lead={lead}
          close={() => setEditing(false)}
        />
      )}
    </RecordDetails>
  );
}

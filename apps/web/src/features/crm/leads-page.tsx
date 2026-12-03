import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  leadStatusSchema,
  type CrmOwnerFilter,
  type LeadStatus,
} from '@crm/contracts';
import { Label } from '@crm/ui';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { useDirectoryState } from '../collaboration/directory-state';
import { leadsOptions } from './queries';
import { OwnerFilter } from './record-filters';
import { RecordDirectory, RecordsTable } from './record-directory';
import { LeadForm } from './lead-form';

export function LeadsPage() {
  return (
    <CollaborationAccess permission="leads.read">
      {(context) => <LeadsDirectory context={context} />}
    </CollaborationAccess>
  );
}

function LeadsDirectory({ context }: { context: CollaborationContext }) {
  const [adding, setAdding] = useState(false);
  const [owner, setOwner] = useState<CrmOwnerFilter>();
  const [status, setStatus] = useState<LeadStatus>();
  const state = useDirectoryState();
  const result = useQuery(
    leadsOptions(context, state.search, state.cursor, status, owner),
  );
  const showOwner = context.access.permissions.includes('members.read');

  return (
    <>
      <RecordDirectory
        context={context}
        kind="lead"
        state={state}
        result={result}
        onAdd={() => setAdding(true)}
        filtered={Boolean(owner || status)}
        filters={
          <>
            <div className="crm-filter-field">
              <Label htmlFor="crm-lead-status">Lead status</Label>
              <select
                id="crm-lead-status"
                className="workspace-select"
                value={status ?? ''}
                onChange={(event) => {
                  const next = leadStatusSchema.safeParse(event.target.value);
                  state.first();
                  setStatus(next.success ? next.data : undefined);
                }}
              >
                <option value="">All statuses</option>
                {LEAD_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {LEAD_STATUS_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <OwnerFilter
              value={owner}
              change={(value) => {
                state.first();
                setOwner(value);
              }}
            />
          </>
        }
      >
        {result.data && (
          <RecordsTable
            label="Leads"
            columns={[
              'Name',
              'Company',
              'Status',
              'Source',
              'AI score',
              ...(showOwner ? ['Owner'] : []),
            ]}
          >
            {result.data.leads.map((lead) => (
              <tr key={lead.id}>
                <td>
                  <Link to="/leads/$leadId" params={{ leadId: lead.id }}>
                    {[lead.firstName, lead.lastName].filter(Boolean).join(' ')}
                  </Link>
                </td>
                <td>{lead.companyName || '—'}</td>
                <td>{LEAD_STATUS_LABELS[lead.status]}</td>
                <td>{lead.source || '—'}</td>
                <td>
                  {lead.score ? (
                    <>
                      {lead.score.value} / 100
                      {lead.score.leadRevision !== lead.revision && (
                        <small className="lead-score-stale">
                          Needs refresh
                        </small>
                      )}
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                {showOwner && <td>{lead.owner?.name ?? 'Unassigned'}</td>}
              </tr>
            ))}
          </RecordsTable>
        )}
      </RecordDirectory>
      {adding && <LeadForm context={context} close={() => setAdding(false)} />}
    </>
  );
}

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearch } from '@tanstack/react-router';
import {
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  leadStatusSchema,
  type CrmOwnerFilter,
  type LeadStatus,
} from '@crm/contracts';
import { SelectField, TableCell, TableRow } from '@crm/ui';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { useDirectoryState } from '../collaboration/directory-state';
import { leadsOptions } from './queries';
import { OwnerFilter } from './record-filters';
import { RecordDirectory, RecordsTable } from './record-directory';
import { LeadDrawer } from '../leads/lead-drawer';

export function LeadsPage() {
  return (
    <CollaborationAccess permission="leads.read">
      {(context) => <LeadsDirectory context={context} />}
    </CollaborationAccess>
  );
}

function LeadsDirectory({ context }: { context: CollaborationContext }) {
  const [adding, setAdding] = useState(false);
  // Home links here with filters already chosen.
  const initial = useSearch({ from: '/leads' });
  const [owner, setOwner] = useState<CrmOwnerFilter | undefined>(
    initial.view === 'mine' || initial.view === 'unassigned'
      ? initial.view
      : undefined,
  );
  const [status, setStatus] = useState<LeadStatus | undefined>(initial.status);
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
            <SelectField
              label="Lead status"
              id="crm-lead-status"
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
            </SelectField>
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
              <TableRow key={lead.id}>
                <TableCell>
                  <Link to="/leads/$leadId" params={{ leadId: lead.id }}>
                    {[lead.firstName, lead.lastName].filter(Boolean).join(' ')}
                  </Link>
                </TableCell>
                <TableCell>{lead.companyName || '—'}</TableCell>
                <TableCell>{LEAD_STATUS_LABELS[lead.status]}</TableCell>
                <TableCell>{lead.source || '—'}</TableCell>
                <TableCell>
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
                </TableCell>
                {showOwner && (
                  <TableCell>{lead.owner?.name ?? 'Unassigned'}</TableCell>
                )}
              </TableRow>
            ))}
          </RecordsTable>
        )}
      </RecordDirectory>
      {adding && (
        <LeadDrawer context={context} close={() => setAdding(false)} />
      )}
    </>
  );
}

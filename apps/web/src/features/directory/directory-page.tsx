import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Label, StatusMessage } from '@crm/ui';
import {
  DIRECTORY_KINDS,
  DIRECTORY_LABELS,
  directoryKindSchema,
  type DirectoryKind,
} from '@crm/contracts';
import { PageHeader } from '../../app/components/page-header';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import {
  DirectoryError,
  DirectorySearch,
} from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { recordPaths } from '../crm/api';
import { searchOptions } from './api';
import { KindDirectory } from './kind-directory';
import { DirectoryRecordLink } from './record-link';

export function DirectoryPage() {
  return (
    <CollaborationAccess permission="directory.read">
      {(context) => <DirectoryContent context={context} />}
    </CollaborationAccess>
  );
}

function DirectoryContent({ context }: { context: CollaborationContext }) {
  const kinds = DIRECTORY_KINDS.filter(
    (kind) =>
      context.access.permissions.includes(`${recordPaths[kind]}.read`) &&
      (kind !== 'deal' ||
        context.access.permissions.includes('pipelines.read')),
  );
  const [kind, setKind] = useState<DirectoryKind | 'all'>('all');
  const [initialSearch, setInitialSearch] = useState('');
  return (
    <div className="collaboration-page crm-page directory-page">
      <PageHeader
        title="Directory"
        description={`Find and organize CRM records in ${context.organizationName}.`}
      />
      {kinds.length ? (
        <>
          <div className="crm-filter-field directory-kind">
            <Label htmlFor="directory-kind">Record type</Label>
            <select
              id="directory-kind"
              className="workspace-select"
              value={kind}
              onChange={(event) => {
                setInitialSearch('');
                setKind(
                  event.target.value === 'all'
                    ? 'all'
                    : directoryKindSchema.parse(event.target.value),
                );
              }}
            >
              <option value="all">All records</option>
              {kinds.map((item) => (
                <option key={item} value={item}>
                  {DIRECTORY_LABELS[item]}
                </option>
              ))}
            </select>
          </div>
          {kind === 'all' ? (
            <GlobalSearch
              context={context}
              select={(kind, q) => {
                setInitialSearch(q);
                setKind(kind);
              }}
            />
          ) : (
            <KindDirectory
              key={kind}
              context={context}
              kind={kind}
              initialSearch={initialSearch}
            />
          )}
        </>
      ) : (
        <StatusMessage title="No readable CRM records">
          Ask a workspace owner for access to the record types you need.
        </StatusMessage>
      )}
    </div>
  );
}

function GlobalSearch({
  context,
  select,
}: {
  context: CollaborationContext;
  select: (kind: DirectoryKind, query: string) => void;
}) {
  const state = useDirectoryState();
  const result = useQuery(searchOptions(context, state.search));
  return (
    <>
      <DirectorySearch
        id="directory-global-search"
        label="Search all CRM records"
        state={state}
      />
      {!state.search ? (
        <p className="activity-meta">
          Search by name or choose a record type for filters and saved views.
        </p>
      ) : result.isError ? (
        <DirectoryError
          error={result.error}
          retry={() => void result.refetch()}
        />
      ) : result.isPending ? (
        <p role="status">Searching records…</p>
      ) : result.data.records.length ? (
        <div className="directory-search-groups">
          {DIRECTORY_KINDS.map((kind) => {
            const rows = result.data.records.filter(
              (record) => record.kind === kind,
            );
            return (
              rows.length > 0 && (
                <section
                  className="crm-record-panel"
                  key={kind}
                  aria-label={DIRECTORY_LABELS[kind]}
                >
                  <h2>{DIRECTORY_LABELS[kind]}</h2>
                  <ul>
                    {rows.map((record) => (
                      <li key={record.id}>
                        <DirectoryRecordLink record={record} />{' '}
                        {record.summary && <small>{record.summary}</small>}
                      </li>
                    ))}
                  </ul>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => select(kind, state.search)}
                  >
                    Open {DIRECTORY_LABELS[kind].toLowerCase()} directory
                  </Button>
                </section>
              )
            );
          })}
        </div>
      ) : (
        <StatusMessage title="No matching records">
          Try another search term.
        </StatusMessage>
      )}
    </>
  );
}

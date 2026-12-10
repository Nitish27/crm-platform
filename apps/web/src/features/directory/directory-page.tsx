import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button, Label, StatusMessage } from '@crm/ui';
import {
  DIRECTORY_KINDS,
  DIRECTORY_LABELS,
  directoryKindSchema,
  type DirectoryKind,
} from '@crm/contracts';
import { PageHeader } from '../../app/components/page-header';
import { assistantAccessOptions } from '../assistant/assistant-api';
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
import { naturalSearchAccessOptions, searchOptions } from './api';
import { KindDirectory } from './kind-directory';
import { NaturalSearch } from './natural-search';
import { DirectorySearchGroups } from './search-groups';

export function DirectoryPage() {
  return (
    <CollaborationAccess permission="directory.read">
      {(context) => <DirectoryContent context={context} />}
    </CollaborationAccess>
  );
}

function DirectoryContent({ context }: { context: CollaborationContext }) {
  const assistant = useQuery(assistantAccessOptions(context));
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
        actions={
          assistant.data?.available && (
            <Button variant="secondary" asChild>
              <Link to="/assistant">Ask AI assistant</Link>
            </Button>
          )
        }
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
  const [natural, setNatural] = useState(false);
  const access = useQuery(naturalSearchAccessOptions(context));
  const available = access.data?.available;
  return (
    <>
      {available && (
        <div
          className="directory-actions directory-search-modes"
          role="group"
          aria-label="Search mode"
        >
          <Button
            variant={natural ? 'secondary' : 'default'}
            aria-pressed={!natural}
            onClick={() => setNatural(false)}
          >
            Search with keywords
          </Button>
          <Button
            variant={natural ? 'default' : 'secondary'}
            aria-pressed={natural}
            onClick={() => setNatural(true)}
          >
            Ask in plain language
          </Button>
        </div>
      )}
      {available && natural ? (
        <NaturalSearch context={context} />
      ) : (
        <KeywordSearch context={context} select={select} />
      )}
    </>
  );
}

function KeywordSearch({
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
        <DirectorySearchGroups
          records={result.data.records}
          openKind={(kind) => select(kind, state.search)}
        />
      ) : (
        <StatusMessage title="No matching records">
          Try another search term.
        </StatusMessage>
      )}
    </>
  );
}

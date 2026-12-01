import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button, StatusMessage } from '@crm/ui';
import { Plus } from 'lucide-react';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from '../collaboration/directory-controls';
import type { useDirectoryState } from '../collaboration/directory-state';

type DirectoryState = ReturnType<typeof useDirectoryState>;
type Page = { total: number; nextCursor: string | null };
const directoryByKind = {
  company: {
    plural: 'companies',
    title: 'Companies',
    description: (workspace: string) => `Manage companies in ${workspace}.`,
  },
  contact: {
    plural: 'contacts',
    title: 'Contacts',
    description: (workspace: string) =>
      `Find and manage the people you work with in ${workspace}.`,
  },
  lead: {
    plural: 'leads',
    title: 'Leads',
    description: (workspace: string) =>
      `Track and qualify potential customers in ${workspace}.`,
  },
} as const;

export function RecordDirectory({
  context,
  kind,
  state,
  result,
  onAdd,
  companyFiltered = false,
  filters,
  filtered = false,
  addPending = false,
  children,
}: {
  context: CollaborationContext;
  kind: 'company' | 'contact' | 'lead';
  state: DirectoryState;
  result: UseQueryResult<Page>;
  onAdd: () => void;
  filtered?: boolean;
  companyFiltered?: boolean;
  filters?: ReactNode;
  addPending?: boolean;
  children: ReactNode;
}) {
  const { plural, title, description } = directoryByKind[kind];
  const canAdd = context.access.permissions.includes(`${plural}.create`);
  const hasFilter = Boolean(state.search || filtered || companyFiltered);
  return (
    <div className="collaboration-page crm-page">
      <PageHeader
        title={title}
        description={description(context.organizationName)}
        actions={
          canAdd && (
            <Button
              id={`crm-add-${kind}`}
              disabled={addPending}
              onClick={onAdd}
            >
              <Plus size={16} aria-hidden="true" />
              Add {kind}
            </Button>
          )
        }
      />
      {companyFiltered && (
        <p className="crm-filter">
          Showing contacts linked to this company.{' '}
          <Link to="/contacts" search={{}}>
            Clear company filter
          </Link>
        </p>
      )}
      <DirectorySearch
        id={`crm-search-${plural}`}
        label={`Search ${plural}`}
        state={state}
      />
      {filters && <div className="crm-directory-filters">{filters}</div>}
      {result.isPending ? (
        <PageSkeleton />
      ) : result.isError ? (
        <DirectoryError
          error={result.error}
          retry={() => (state.cursor ? state.first() : void result.refetch())}
        />
      ) : (
        <>
          <p className="workspace-result-count" role="status">
            {result.data.total} {result.data.total === 1 ? kind : plural}
          </p>
          {result.data.total === 0 ? (
            <StatusMessage
              title={hasFilter ? `No matching ${plural}` : `No ${plural} yet`}
            >
              {hasFilter
                ? 'Try a different search or clear the filter.'
                : canAdd
                  ? `Use Add ${kind} to create the first record.`
                  : `New ${plural} will appear here when a teammate adds them.`}
            </StatusMessage>
          ) : (
            children
          )}
          {(result.data.nextCursor || state.page > 1) && (
            <DirectoryPaging
              state={state}
              nextCursor={result.data.nextCursor}
              label={title}
            />
          )}
        </>
      )}
    </div>
  );
}
export function RecordsTable({
  label,
  columns,
  children,
}: {
  label: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div
      className="collaboration-table-scroll"
      role="region"
      aria-label={label + ' results'}
      tabIndex={0}
    >
      <table className="collaboration-table crm-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Label } from '@crm/ui';
import type { PlatformDirectoryQuery } from '@crm/contracts';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { useRegionalFormat } from '../settings/use-regional-format';
import { PlatformAccess } from './platform-access';
import { PlatformActivity, PlatformQueues } from './platform-activity';
import {
  platformDirectoryOptions,
  platformOverviewOptions,
  type Operator,
} from './platform-api';
import './platform.css';

export function PlatformPage() {
  return (
    <PlatformAccess>
      {(operator) => (
        <PlatformOverview key={operator.userId} operator={operator} />
      )}
    </PlatformAccess>
  );
}

function PlatformOverview({ operator }: { operator: Operator }) {
  const overview = useQuery(platformOverviewOptions(operator));
  const { number } = useRegionalFormat();
  const data = overview.data;
  return (
    <div className="platform-page">
      <PageHeader
        title="Platform administration"
        description={
          operator.role === 'ADMIN'
            ? 'Platform administrator'
            : 'Platform support · Read-only access'
        }
      />
      {overview.isError ? (
        <DirectoryError
          error={overview.error}
          retry={() => void overview.refetch()}
        />
      ) : !data ? (
        <PageSkeleton />
      ) : (
        <>
          <dl className="platform-counts" aria-label="Platform overview">
            {(
              [
                ['Workspaces', data.workspaces],
                ['Suspended', data.suspended],
                ['Created in 30 days', data.newWorkspaces30d],
                ['Active CRM trials', data.trials],
                ['Active Stripe subscriptions', data.subscriptions],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{number(value)}</dd>
              </div>
            ))}
          </dl>
          <PlatformQueues queues={data.queues} />
        </>
      )}
      <WorkspaceDirectory operator={operator} />
      {overview.isSuccess && (
        <PlatformActivity activity={overview.data.activity} allWorkspaces />
      )}
    </div>
  );
}

function WorkspaceDirectory({ operator }: { operator: Operator }) {
  const [filter, setFilter] = useState<PlatformDirectoryQuery['state']>('all');
  const state = useDirectoryState();
  const directory = useQuery(
    platformDirectoryOptions(operator, {
      q: state.search,
      state: filter,
      ...(state.cursor && { cursor: state.cursor }),
    }),
  );
  return (
    <section className="platform-panel" aria-labelledby="platform-directory">
      <h2 id="platform-directory">Workspace inventory</h2>
      <div className="platform-filters">
        <DirectorySearch
          id="platform-search"
          label="Search by workspace name or slug"
          state={state}
        />
        <div className="platform-field">
          <Label htmlFor="platform-state">Workspace status</Label>
          <select
            className="ui-input"
            id="platform-state"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value as PlatformDirectoryQuery['state']);
              state.first();
            }}
          >
            <option value="all">All workspaces</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>
      {directory.isPending ? (
        <PageSkeleton />
      ) : directory.isError ? (
        <DirectoryError
          error={directory.error}
          retry={() => {
            if (state.page > 1) state.first();
            else void directory.refetch();
          }}
        />
      ) : (
        <>
          {directory.data.workspaces.length ? (
            <ul className="platform-list" aria-label="Platform workspaces">
              {directory.data.workspaces.map((workspace) => (
                <li key={workspace.id}>
                  <div>
                    <Link
                      to="/platform/workspaces/$organizationId"
                      params={{ organizationId: workspace.id }}
                    >
                      {workspace.name}
                    </Link>
                    <span className="platform-muted">{workspace.slug}</span>
                  </div>
                  <span>{workspace.suspendedAt ? 'Suspended' : 'Active'}</span>
                  <span>
                    {workspace.source === 'TRIAL'
                      ? 'Pro trial'
                      : workspace.plan === 'PRO'
                        ? 'Pro'
                        : 'Free'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="platform-muted">
              No matching workspaces.
            </p>
          )}
          <DirectoryPaging
            state={state}
            nextCursor={directory.data.nextCursor}
            label="Platform workspace"
          />
        </>
      )}
    </section>
  );
}

import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from '@tanstack/react-router';
import { Button, Skeleton, StatusMessage } from '@crm/ui';
import { currentData } from '../../app/current-data';
import { authSessionOptions } from '../auth/api';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { organizationOptions } from '../organizations/queries';
import { WorkspaceAccess } from '../organizations/workspace-access';
import { homeOptions } from '../settings/queries';
import { useRegionalFormat } from '../settings/use-regional-format';
import { HomeActivity } from './home-activity';
import { todayOptions } from './home-api';
import { HomeDeals } from './home-deals';
import { HomeMeetings } from './home-meetings';
import { HomeSales } from './home-sales';
import { HomeSetup } from './home-setup';
import { HomeTasks } from './home-tasks';
import { greeting, summarize } from './home-summary';
import './home.css';

export function HomePage() {
  return (
    <WorkspaceAccess>
      {({ directory }) =>
        directory.activeOrganization ? (
          <CollaborationAccess permission="organization.read">
            {(context) => <Home context={context} />}
          </CollaborationAccess>
        ) : (
          <Navigate
            to={directory.total ? '/workspaces' : '/onboarding'}
            replace
          />
        )
      }
    </WorkspaceAccess>
  );
}

function Home({ context }: { context: CollaborationContext }) {
  const auth = useQuery(authSessionOptions);
  const workspace = useQuery(
    organizationOptions(context.userId, context.organizationId),
  );
  const organization = currentData(workspace);
  const options = homeOptions(context);
  const home = useQuery({
    ...options,
    queryKey: [
      ...options.queryKey,
      context.access.role.id,
      ...context.access.permissions,
    ],
  });
  const overview = currentData(home);
  const today = useQuery(todayOptions(context));
  const day = currentData(today);
  const format = useRegionalFormat(organization);
  const firstName = auth.data?.user?.name.trim().split(/\s+/)[0] ?? '';
  const can = (...grants: CollaborationContext['access']['permissions']) =>
    grants.every((grant) => context.access.permissions.includes(grant));
  if (workspace.isError && !organization)
    return (
      <div className="home-page">
        <header className="home-header">
          <h1 tabIndex={-1}>Workspace unavailable</h1>
        </header>
        <StatusMessage
          tone="error"
          title="This workspace could not be opened"
          action={
            <Button asChild variant="secondary">
              <Link to="/workspaces">Choose a workspace</Link>
            </Button>
          }
        >
          {workspace.error.message}
        </StatusMessage>
      </div>
    );
  return (
    <div className="home-page">
      <header className="home-header">
        <h1 tabIndex={-1}>
          {greeting(new Date().getHours())}, {firstName}
        </h1>
        {day ? (
          <p>
            {format.day(day.date, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
            . {summarize(day)}
          </p>
        ) : (
          today.isPending && <Skeleton className="home-summary-loading" />
        )}
      </header>
      {overview && <HomeSetup context={context} items={overview.checklist} />}
      {today.isError && (
        <StatusMessage
          tone="error"
          title={`Today’s work could not be ${day ? 'refreshed' : 'loaded'}`}
          action={
            <Button onClick={() => void today.refetch()}>Try again</Button>
          }
        >
          {today.error.message}
        </StatusMessage>
      )}
      {today.isPending && <HomeLoading />}
      {day && (
        <div className="home-grid">
          <HomeColumn>
            {day.tasks && (
              <HomeTasks context={context} tasks={day.tasks} date={day.date} />
            )}
            {day.deals && (
              <HomeDeals context={context} deals={day.deals} date={day.date} />
            )}
          </HomeColumn>
          <HomeColumn aside>
            {day.meetings && (
              <HomeMeetings meetings={day.meetings} time={format.time} />
            )}
            {can('sales.read', 'deals.read', 'pipelines.read') && (
              <HomeSales
                context={context}
                month={day.date.slice(0, 7)}
                currency={day.deals?.currency ?? null}
              />
            )}
            {overview && (
              <HomeActivity
                context={context}
                home={overview}
                displayTime={format.date}
              />
            )}
          </HomeColumn>
        </div>
      )}
    </div>
  );
}

function HomeColumn({
  aside = false,
  children,
}: {
  aside?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={aside ? 'home-column home-aside' : 'home-column'}>
      {children}
    </div>
  );
}

function HomeLoading() {
  return (
    <div className="home-grid" role="status" aria-label="Loading your day">
      <HomeColumn>
        <Skeleton className="home-block-loading" />
        <Skeleton className="home-block-loading" />
      </HomeColumn>
      <HomeColumn aside>
        <Skeleton className="home-block-loading" />
      </HomeColumn>
    </div>
  );
}

import { Navigate, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
import { Building2, ArrowUpRight, UsersRound } from 'lucide-react';
import type { AccountUser, OrganizationSummary } from '@crm/contracts';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { WorkspaceAccess } from './workspace-access';
import { organizationOptions } from './queries';
import { accessOptions } from '../collaboration/queries';
import { homeOptions } from '../settings/queries';
import { useRegionalFormat } from '../settings/use-regional-format';
import { WorkspaceChecklist } from './workspace-checklist';
import { WorkspaceActivity } from './workspace-activity';
import { WorkspacePeople } from './workspace-people';

export function WorkspacePage() {
  return (
    <WorkspaceAccess>
      {({ user, directory }) =>
        directory.activeOrganization ? (
          <WorkspaceContent
            key={directory.activeOrganization.id}
            user={user}
            organization={directory.activeOrganization}
          />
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
function WorkspaceContent({
  user,
  organization,
}: {
  user: AccountUser;
  organization: OrganizationSummary;
}) {
  const scope = { userId: user.id, organizationId: organization.id };
  const view = useQuery(organizationOptions(user.id, organization.id));
  const access = useQuery(accessOptions(scope));
  const signature = access.data
    ? [access.data.role.id, ...access.data.permissions].join(':')
    : '';
  const options = homeOptions(scope);
  const home = useQuery({
    ...options,
    queryKey: [...options.queryKey, signature],
    enabled: access.isSuccess,
  });
  const format = useRegionalFormat(view.data);
  if (view.isPending || access.isPending || (home.isPending && !access.isError))
    return <PageSkeleton />;
  if (view.isError || home.isError || access.isError)
    return (
      <StatusMessage
        tone="error"
        title="Workspace unavailable"
        action={
          <Button asChild variant="secondary">
            <Link to="/workspaces">Choose a workspace</Link>
          </Button>
        }
      >
        {view.error?.message ?? home.error?.message ?? access.error?.message}
      </StatusMessage>
    );
  if (!home.data) return <PageSkeleton />;
  return (
    <div className="workspace-page">
      <PageHeader
        eyebrow="YOUR WORKSPACE"
        title={view.data.name}
        description={`Welcome, ${user.name}. Your workspace is ready.`}
      />
      <section
        className="workspace-overview"
        aria-labelledby="workspace-overview-heading"
      >
        <div className="workspace-overview-heading">
          <span className="workspace-icon">
            <Building2 size={26} aria-hidden="true" />
          </span>
          <div>
            <h2 id="workspace-overview-heading">A place to work, together.</h2>
            <p>{view.data.slug}</p>
          </div>
          <span className="workspace-role">
            {view.data.membership.role.name}
          </span>
        </div>
        <dl className="workspace-facts">
          <div>
            <dt>
              <UsersRound size={16} aria-hidden="true" />
              Members
            </dt>
            <dd>
              {home.data.memberCount === null
                ? 'Restricted'
                : format.number(home.data.memberCount)}
            </dd>
          </div>
          <div>
            <dt>Time zone</dt>
            <dd>{view.data.timeZone.replaceAll('_', ' ')}</dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>{format.date(view.data.createdAt)}</dd>
          </div>
        </dl>
      </section>
      <div className="workspace-lower-grid">
        <WorkspaceChecklist scope={scope} items={home.data.checklist} />
        <div className="workspace-home-aside">
          <WorkspaceActivity home={home.data} workspace={view.data} />
          <WorkspacePeople home={home.data} />
          <section
            className="workspace-card workspace-next"
            aria-labelledby="workspace-next-heading"
          >
            <p className="section-eyebrow">WHAT COMES NEXT</p>
            <h2 id="workspace-next-heading">Make yourself at home.</h2>
            <p>
              Your workspace supports people, roles and teams. CRM features are
              still pending.
            </p>
            <div className="workspace-links">
              {home.data.teamCount !== null && (
                <Link to="/teams">
                  View {format.number(home.data.teamCount)} teams{' '}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              )}
              <Link to="/settings/workspace">
                Workspace settings <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/workspaces">
                Manage your workspaces{' '}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/settings/security">
                Review account security{' '}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

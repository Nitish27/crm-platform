import { Navigate, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
import { Building2, Check, ArrowUpRight, UsersRound } from 'lucide-react';
import type { AccountUser, OrganizationSummary } from '@crm/contracts';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { WorkspaceAccess } from './workspace-access';
import { organizationOptions } from './queries';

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
  const view = useQuery(organizationOptions(user.id, organization.id));
  if (view.isPending) return <PageSkeleton />;
  if (view.isError)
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
        {view.error.message}
      </StatusMessage>
    );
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
            <dd>{view.data.memberCount}</dd>
          </div>
          <div>
            <dt>Time zone</dt>
            <dd>{view.data.timeZone.replaceAll('_', ' ')}</dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>
              {new Intl.DateTimeFormat('en', {
                dateStyle: 'medium',
                timeZone: view.data.timeZone,
              }).format(new Date(view.data.createdAt))}
            </dd>
          </div>
        </dl>
      </section>
      <div className="workspace-lower-grid">
        <section
          className="workspace-card"
          aria-labelledby="workspace-setup-heading"
        >
          <p className="section-eyebrow">THE FIRST STEPS</p>
          <h2 id="workspace-setup-heading">You’re off to a good start.</h2>
          <p>Your account and workspace are ready.</p>
          <ul className="workspace-checklist">
            <li>
              <Check size={17} aria-hidden="true" />
              <div>
                <strong>Email verified</strong>
                <span>Your account is confirmed.</span>
              </div>
            </li>
            <li>
              <Check size={17} aria-hidden="true" />
              <div>
                <strong>Workspace created</strong>
                <span>
                  You’re signed in as{' '}
                  {view.data.membership.role.name.toLowerCase()}.
                </span>
              </div>
            </li>
          </ul>
        </section>
        <section
          className="workspace-card workspace-next"
          aria-labelledby="workspace-next-heading"
        >
          <p className="section-eyebrow">WHAT COMES NEXT</p>
          <h2 id="workspace-next-heading">Building the foundation.</h2>
          <p>
            Team invitations and permissions are planned next. CRM features are
            still pending.
          </p>
          <div className="workspace-links">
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
  );
}

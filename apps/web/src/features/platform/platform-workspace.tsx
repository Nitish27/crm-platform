import { Link, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
import type { PlatformWorkspace } from '@crm/contracts';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { useRegionalFormat } from '../settings/use-regional-format';
import { PlatformAccess } from './platform-access';
import { PlatformActivity, PlatformQueues } from './platform-activity';
import { PlatformActions } from './platform-actions';
import { platformWorkspaceOptions, type Operator } from './platform-api';
import './platform.css';

export function PlatformWorkspacePage() {
  const { organizationId } = useParams({
    from: '/platform/workspaces/$organizationId',
  });
  return (
    <PlatformAccess>
      {(operator) => (
        <WorkspaceDetails
          key={organizationId}
          operator={operator}
          id={organizationId}
        />
      )}
    </PlatformAccess>
  );
}

function WorkspaceDetails({
  operator,
  id,
}: {
  operator: Operator;
  id: string;
}) {
  const detail = useQuery(platformWorkspaceOptions(operator, id));
  if (detail.isPending) return <PageSkeleton />;
  if (detail.isError)
    return (
      <StatusMessage
        tone="error"
        title="Unable to load workspace"
        action={
          <Button asChild variant="secondary">
            <Link to="/platform">Workspace inventory</Link>
          </Button>
        }
      >
        {detail.error.message}
      </StatusMessage>
    );
  const { workspace, queues, activity } = detail.data;
  return (
    <div className="platform-page">
      <PageHeader
        title={workspace.name}
        description={workspace.slug}
        actions={
          <Button asChild variant="secondary">
            <Link to="/platform">Platform administration</Link>
          </Button>
        }
      />
      <WorkspaceFacts workspace={workspace} />
      {operator.role === 'ADMIN' && (
        <PlatformActions operator={operator} workspace={workspace} />
      )}
      <PlatformQueues queues={queues} />
      <PlatformActivity activity={activity} />
    </div>
  );
}

function WorkspaceFacts({ workspace }: { workspace: PlatformWorkspace }) {
  const format = useRegionalFormat();
  const fields = [
    [
      'Workspace status',
      workspace.suspendedAt
        ? 'Suspended since ' + format.date(workspace.suspendedAt)
        : 'Active',
    ],
    ['Created', format.date(workspace.createdAt)],
    ['Members', format.number(workspace.members)],
    ['Workflows', format.number(workspace.workflows)],
    ['Saved reports', format.number(workspace.reports)],
    [
      'Scheduled reports',
      workspace.reportsPaused
        ? 'Paused'
        : workspace.suspendedAt
          ? 'Held during suspension'
          : 'Enabled',
    ],
    [
      'Webhook delivery',
      workspace.webhooksPaused
        ? 'Paused'
        : workspace.suspendedAt
          ? 'Held during suspension'
          : 'Enabled',
    ],
    [
      'Plan',
      workspace.source === 'TRIAL'
        ? 'Pro trial'
        : workspace.plan === 'PRO'
          ? 'Pro subscription'
          : 'Free',
    ],
    [
      'Subscription status',
      workspace.billingStatus === 'NONE'
        ? 'No subscription'
        : workspace.billingStatus.toLowerCase().replaceAll('_', ' '),
    ],
    ...(workspace.source === 'TRIAL' && workspace.trialEndsAt
      ? [['Trial ends', format.date(workspace.trialEndsAt)]]
      : []),
    ...(workspace.trialExtendedAt
      ? [['Trial extended', format.date(workspace.trialExtendedAt)]]
      : []),
    ...(workspace.currentPeriodEnd
      ? [['Subscription period ends', format.date(workspace.currentPeriodEnd)]]
      : []),
  ];
  return (
    <section
      className="platform-panel"
      aria-labelledby="platform-workspace-status"
    >
      <h2 id="platform-workspace-status">Workspace status and billing</h2>
      <dl className="platform-facts">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

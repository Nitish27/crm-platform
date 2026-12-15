import { useEffect, type ReactNode } from 'react';
import type { PermissionKey, WorkspaceAccess as Access } from '@crm/contracts';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from '@tanstack/react-router';
import { Button, StatusMessage } from '@crm/ui';
import { WorkspaceAccess } from '../organizations/workspace-access';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { accessOptions } from './queries';
import type { Scope } from './api';

export type CollaborationContext = Scope & {
  organizationName: string;
  access: Access;
};
export function CollaborationAccess({
  permission,
  children,
}: {
  permission: PermissionKey;
  children: (context: CollaborationContext) => ReactNode;
}) {
  return (
    <WorkspaceAccess>
      {({ user, directory }) =>
        directory.activeOrganization ? (
          <PermissionContent
            key={`${user.id}:${directory.activeOrganization.id}`}
            scope={{
              userId: user.id,
              organizationId: directory.activeOrganization.id,
            }}
            organizationName={directory.activeOrganization.name}
            permission={permission}
          >
            {children}
          </PermissionContent>
        ) : (
          <Navigate to="/workspace" replace />
        )
      }
    </WorkspaceAccess>
  );
}
const openOverlay =
  '[role="menu"][data-state="open"], [role="dialog"][data-state="open"]';

function PermissionContent({
  scope,
  organizationName,
  permission,
  children,
}: {
  scope: Scope;
  organizationName: string;
  permission: PermissionKey;
  children: (context: CollaborationContext) => ReactNode;
}) {
  const access = useQuery(accessOptions(scope));
  const signature = access.data
    ? `${access.data.role.id}:${[...access.data.permissions].sort().join(',')}`
    : '';
  useEffect(() => {
    // Losing focus would close a menu opened while access was still loading.
    if (access.isSuccess && !document.activeElement?.closest(openOverlay))
      document.querySelector<HTMLElement>('#main h1')?.focus();
  }, [scope.userId, scope.organizationId, access.isSuccess, signature]);
  if (access.isPending) return <PageSkeleton />;
  if (access.isError)
    return (
      <div className="collaboration-page">
        <h1 tabIndex={-1}>Workspace access unavailable</h1>
        <StatusMessage
          tone="error"
          title="Unable to check workspace access"
          action={
            <Button onClick={() => void access.refetch()}>Try again</Button>
          }
        >
          {access.error.message}
        </StatusMessage>
        <Link to="/workspaces">Choose a workspace</Link>
      </div>
    );
  if (!access.data.permissions.includes(permission))
    return (
      <div className="collaboration-page">
        <h1 tabIndex={-1}>Access restricted</h1>
        <StatusMessage title="Your role cannot open this page">
          Ask a workspace owner if you need a different role.
        </StatusMessage>
        <Button asChild variant="secondary">
          <Link to="/workspace">Return to workspace</Link>
        </Button>
      </div>
    );
  return (
    <div key={signature}>
      {children({ ...scope, organizationName, access: access.data })}
    </div>
  );
}

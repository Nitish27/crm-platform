import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from '@tanstack/react-router';
import { Button, StatusMessage } from '@crm/ui';
import type { AccountUser, OrganizationDirectory } from '@crm/contracts';
import { authSessionOptions } from '../auth/api';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { currentData } from '../../app/current-data';
import { useOrganizationDirectory, useWorkspaceTransition } from './queries';

export function WorkspaceAccess({
  children,
}: {
  children: (context: {
    user: AccountUser;
    directory: OrganizationDirectory;
  }) => ReactNode;
}) {
  const auth = useQuery(authSessionOptions);
  const directory = useOrganizationDirectory();
  const pending = useWorkspaceTransition((state) => state.pending);
  if (auth.isPending) return <PageSkeleton />;
  if (!auth.data?.user) {
    if (auth.isError)
      return (
        <StatusMessage
          tone="error"
          title="Unable to check your account"
          action={
            <Button onClick={() => void auth.refetch()}>Try again</Button>
          }
        >
          Check your connection and try again.
        </StatusMessage>
      );
    return <Navigate to="/sign-in" replace />;
  }
  if (pending || directory.isPending) return <PageSkeleton />;
  const workspaces = currentData(directory);
  if (!workspaces)
    return (
      <StatusMessage
        tone="error"
        title="Unable to load workspaces"
        action={
          <Button onClick={() => void directory.refetch()}>Try again</Button>
        }
      >
        {directory.error?.message}
      </StatusMessage>
    );
  return children({ user: auth.data.user, directory: workspaces });
}

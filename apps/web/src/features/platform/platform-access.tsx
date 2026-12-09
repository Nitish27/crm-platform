import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from '@tanstack/react-router';
import { Button, StatusMessage } from '@crm/ui';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { authSessionOptions } from '../auth/api';
import { usePlatformRole, type Operator } from './platform-api';

export function PlatformAccess({
  children,
}: {
  children: (operator: Operator) => ReactNode;
}) {
  const account = useQuery(authSessionOptions);
  const access = usePlatformRole();
  if (account.isPending) return <PageSkeleton />;
  if (account.isError || access.isError)
    return (
      <StatusMessage
        tone="error"
        title="Unable to check platform access"
        action={
          <Button
            onClick={() =>
              void (account.isError ? account.refetch() : access.refetch())
            }
          >
            Try again
          </Button>
        }
      >
        {account.error?.message ?? access.error?.message}
      </StatusMessage>
    );
  const userId = account.data?.user?.id;
  if (!userId) return <Navigate to="/sign-in" replace />;
  if (access.isPending) return <PageSkeleton />;
  const role = access.data.role;
  if (!role)
    return (
      <StatusMessage
        tone="error"
        title="Platform access required"
        action={
          <Button variant="secondary" asChild>
            <Link to="/workspaces">Your workspaces</Link>
          </Button>
        }
      >
        This account does not have a platform role.
      </StatusMessage>
    );
  return children({ userId, role });
}

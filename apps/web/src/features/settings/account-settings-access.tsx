import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from '@tanstack/react-router';
import type { AccountSettings } from '@crm/contracts';
import { Button, StatusMessage } from '@crm/ui';
import { authSessionOptions } from '../auth/api';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { useAccountSettings } from './queries';
import { SettingsLayout } from './settings-layout';

export function AccountSettingsAccess({
  children,
}: {
  children: (value: {
    userId: string;
    settings: AccountSettings;
    reload: () => Promise<AccountSettings | undefined>;
  }) => ReactNode;
}) {
  const auth = useQuery(authSessionOptions);
  const settings = useAccountSettings();
  if (auth.isPending) return <PageSkeleton />;
  if (!auth.data?.user && !auth.isError)
    return <Navigate to="/sign-in" replace />;
  const retry = () => {
    void auth.refetch();
    void settings.refetch();
  };
  const error = (
    <StatusMessage
      tone="error"
      title="Settings unavailable"
      action={<Button onClick={retry}>Try again</Button>}
    >
      Check your connection and try again. Your draft is kept while you retry.
    </StatusMessage>
  );
  return (
    <SettingsLayout>
      {settings.data && auth.data?.user ? (
        <div key={auth.data.user.id}>
          {(settings.isError || auth.isError) && error}
          {children({
            userId: auth.data.user.id,
            settings: settings.data,
            reload: async () => {
              const result = await settings.refetch();
              return result.isSuccess ? result.data : undefined;
            },
          })}
        </div>
      ) : auth.isError || settings.isError ? (
        error
      ) : (
        <PageSkeleton />
      )}
    </SettingsLayout>
  );
}

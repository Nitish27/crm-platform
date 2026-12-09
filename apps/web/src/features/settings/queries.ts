import { queryOptions, useQuery } from '@tanstack/react-query';
import type { AccountSettings, AuthSession } from '@crm/contracts';
import { queryClient } from '../../app/query-client';
import { authSessionOptions } from '../auth/api';
import type { Scope } from '../collaboration/api';
import { getAccountSettings, getHome, getWorkspaceSettings } from './api';

export const accountSettingsOptions = (userId: string) =>
  queryOptions({
    queryKey: ['account', userId, 'settings'],
    queryFn: ({ signal }) => getAccountSettings(signal),
    staleTime: 15000,
    retry: false,
    refetchOnWindowFocus: 'always' as const,
  });
export function useAccountSettings() {
  const auth = useQuery(authSessionOptions);
  return useQuery({
    ...accountSettingsOptions(auth.data?.user?.id ?? ''),
    enabled: Boolean(auth.data?.user),
  });
}
export const workspaceSettingsOptions = (scope: Scope) =>
  queryOptions({
    queryKey: ['tenant', scope.userId, scope.organizationId, 'settings'],
    queryFn: ({ signal }) => getWorkspaceSettings(scope, signal),
    retry: false,
  });
export const homeOptions = (scope: Scope) =>
  queryOptions({
    queryKey: ['tenant', scope.userId, scope.organizationId, 'home'],
    queryFn: ({ signal }) => getHome(scope, signal),
    retry: false,
  });
export function currentAccount(userId: string) {
  return (
    queryClient.getQueryData<AuthSession>(authSessionOptions.queryKey)?.user
      ?.id === userId
  );
}
export function refreshSettings() {
  for (const key of ['account', 'auth', 'tenant', 'organizations'])
    void queryClient.invalidateQueries({ queryKey: [key] });
}
export function settingsSaved(userId: string, data: AccountSettings) {
  if (!currentAccount(userId)) return;
  queryClient.setQueryData(accountSettingsOptions(userId).queryKey, data);
  refreshSettings();
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel('crm:settings');
  channel.postMessage('changed');
  channel.close();
}

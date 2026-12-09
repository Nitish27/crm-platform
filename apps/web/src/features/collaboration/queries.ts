import { queryOptions, useQuery } from '@tanstack/react-query';
import { toast } from '@crm/ui';
import { authSessionOptions } from '../auth/api';
import {
  changeWorkspace,
  useOrganizationDirectory,
  useWorkspaceTransition,
} from '../organizations/queries';
import {
  getAccess,
  getInvitations,
  getMembers,
  getRoles,
  getTeam,
  getTeamMembers,
  getTeams,
  type Scope,
} from './api';

const key = (scope: Scope) =>
  ['tenant', scope.userId, scope.organizationId] as const;
export const accessOptions = (scope: Scope) =>
  queryOptions({
    queryKey: [...key(scope), 'access'],
    queryFn: ({ signal }) => getAccess(scope, signal),
    retry: false,
    staleTime: 15000,
    refetchOnWindowFocus: 'always' as const,
    refetchInterval: 60000,
  });
export const rolesOptions = (scope: Scope) =>
  queryOptions({
    queryKey: [...key(scope), 'roles'],
    queryFn: ({ signal }) => getRoles(scope, signal),
    retry: false,
  });
export const membersOptions = (scope: Scope, q = '', cursor?: string) =>
  queryOptions({
    queryKey: [...key(scope), 'members', q, cursor ?? null],
    queryFn: ({ signal }) => getMembers(scope, q, cursor, signal),
    retry: false,
  });
export const invitationsOptions = (scope: Scope, q = '', cursor?: string) =>
  queryOptions({
    queryKey: [...key(scope), 'invitations', q, cursor ?? null],
    queryFn: ({ signal }) => getInvitations(scope, q, cursor, signal),
    retry: false,
  });
export const teamsOptions = (scope: Scope, q = '', cursor?: string) =>
  queryOptions({
    queryKey: [...key(scope), 'teams', q, cursor ?? null],
    queryFn: ({ signal }) => getTeams(scope, q, cursor, signal),
    retry: false,
  });
export const teamOptions = (scope: Scope, id: string) =>
  queryOptions({
    queryKey: [...key(scope), 'team', id],
    queryFn: ({ signal }) => getTeam(scope, id, signal),
    retry: false,
  });
export const teamMembersOptions = (
  scope: Scope,
  id: string,
  q = '',
  cursor?: string,
) =>
  queryOptions({
    queryKey: [...key(scope), 'team', id, 'members', q, cursor ?? null],
    queryFn: ({ signal }) => getTeamMembers(scope, id, q, cursor, signal),
    retry: false,
  });
export function useWorkspacePermissions() {
  const auth = useQuery(authSessionOptions);
  const directory = useOrganizationDirectory();
  const pending = useWorkspaceTransition((state) => state.pending);
  const scope = {
    userId: auth.data?.user?.id ?? '',
    organizationId: directory.data?.activeOrganization?.id ?? '',
  };
  const access = useQuery({
    ...accessOptions(scope),
    enabled: Boolean(scope.userId && scope.organizationId) && !pending,
  });
  return {
    ...access,
    scope,
    permissions: access.isSuccess && !pending ? access.data.permissions : [],
  };
}
export const refreshCollaboration = (userId: string) =>
  changeWorkspace(userId, () => Promise.resolve());
export function collaborationSuccess(
  userId: string,
  message: string,
  close: () => void,
) {
  return async () => {
    close();
    toast.success(message);
    await refreshCollaboration(userId);
    document.querySelector<HTMLElement>('#main h1')?.focus();
  };
}

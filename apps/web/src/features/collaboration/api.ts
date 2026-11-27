import {
  invitationInputSchema,
  invitationListSchema,
  memberListSchema,
  roleCatalogSchema,
  successSchema,
  teamListSchema,
  teamMemberListSchema,
  teamResultSchema,
  workspaceAccessSchema,
  type InvitationInput,
  type TeamInput,
} from '@crm/contracts';
import { authenticatedMutation, readApi } from '../auth/api';

export type Scope = { userId: string; organizationId: string };
const root = (scope: Scope) =>
  `organizations/${encodeURIComponent(scope.organizationId)}`;
const page = (q = '', cursor?: string) => {
  const params = new URLSearchParams({ q, limit: '20' });
  if (cursor) params.set('cursor', cursor);
  return `?${params}`;
};
export const getAccess = (scope: Scope, signal?: AbortSignal) =>
  readApi(`${root(scope)}/access`, workspaceAccessSchema, signal);
export const getRoles = (scope: Scope, signal?: AbortSignal) =>
  readApi(`${root(scope)}/roles`, roleCatalogSchema, signal);
export const getMembers = (
  scope: Scope,
  q = '',
  cursor?: string,
  signal?: AbortSignal,
) =>
  readApi(`${root(scope)}/members${page(q, cursor)}`, memberListSchema, signal);
export const getInvitations = (
  scope: Scope,
  q = '',
  cursor?: string,
  signal?: AbortSignal,
) =>
  readApi(
    `${root(scope)}/invitations${page(q, cursor)}`,
    invitationListSchema,
    signal,
  );
export const inviteMember = (scope: Scope, input: InvitationInput) =>
  authenticatedMutation(
    `${root(scope)}/invitations`,
    invitationInputSchema.parse(input),
    successSchema,
  );
export const changeMemberRole = (scope: Scope, id: string, roleId: string) =>
  authenticatedMutation(
    `${root(scope)}/members/${encodeURIComponent(id)}`,
    { roleId },
    successSchema,
    'PATCH',
  );
export const removeMember = (scope: Scope, id: string) =>
  authenticatedMutation(
    `${root(scope)}/members/${encodeURIComponent(id)}`,
    {},
    successSchema,
    'DELETE',
  );
export const resendInvitation = (scope: Scope, id: string) =>
  authenticatedMutation(
    `${root(scope)}/invitations/${encodeURIComponent(id)}/resend`,
    {},
    successSchema,
  );
export const revokeInvitation = (scope: Scope, id: string) =>
  authenticatedMutation(
    `${root(scope)}/invitations/${encodeURIComponent(id)}/revoke`,
    {},
    successSchema,
  );
export const getTeams = (
  scope: Scope,
  q = '',
  cursor?: string,
  signal?: AbortSignal,
) => readApi(`${root(scope)}/teams${page(q, cursor)}`, teamListSchema, signal);
export const getTeam = (scope: Scope, id: string, signal?: AbortSignal) =>
  readApi(
    `${root(scope)}/teams/${encodeURIComponent(id)}`,
    teamResultSchema,
    signal,
  );
export const getTeamMembers = (
  scope: Scope,
  id: string,
  q = '',
  cursor?: string,
  signal?: AbortSignal,
) =>
  readApi(
    `${root(scope)}/teams/${encodeURIComponent(id)}/members${page(q, cursor)}`,
    teamMemberListSchema,
    signal,
  );
export const createTeam = (scope: Scope, input: TeamInput) =>
  authenticatedMutation(`${root(scope)}/teams`, input, teamResultSchema);
export const updateTeam = (scope: Scope, id: string, input: TeamInput) =>
  authenticatedMutation(
    `${root(scope)}/teams/${encodeURIComponent(id)}`,
    input,
    teamResultSchema,
    'PATCH',
  );
export const deleteTeam = (scope: Scope, id: string) =>
  authenticatedMutation(
    `${root(scope)}/teams/${encodeURIComponent(id)}`,
    {},
    successSchema,
    'DELETE',
  );
export const assignTeamMember = (
  scope: Scope,
  teamId: string,
  membershipId: string,
  add: boolean,
) =>
  authenticatedMutation(
    `${root(scope)}/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(membershipId)}`,
    {},
    successSchema,
    add ? 'PUT' : 'DELETE',
  );

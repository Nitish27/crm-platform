import { useMemo } from 'react';
import { currentData } from '../../app/current-data';
import {
  useOrganizationDirectory,
  useWorkspaceTransition,
} from '../organizations/queries';
import type { CollaborationContext } from './collaboration-access';
import { useWorkspacePermissions } from './queries';

/** Stands in for a query's scope while the query is disabled. */
export const noWorkspaceContext: CollaborationContext = {
  userId: '',
  organizationId: '',
  organizationName: '',
  access: {
    organizationId: '',
    membershipId: '',
    role: { id: '', key: 'VIEWER', name: '' },
    permissions: [],
    assignableRoles: [],
  },
};

/**
 * The workspace for a record the user is still typing. It outlives an access
 * check that failed temporarily, and ends when access is refused or the
 * workspace changes. Use it for nothing else: failed checks hide private content.
 */
export function useDraftContext(): CollaborationContext | null {
  const access = useWorkspacePermissions();
  const pending = useWorkspaceTransition((state) => state.pending);
  const directory = useOrganizationDirectory();
  const organizationName = directory.data?.activeOrganization?.name;
  const { userId, organizationId } = access.scope;
  const granted = pending ? undefined : currentData(access);
  return useMemo(
    () =>
      granted?.permissions.length && organizationName
        ? { userId, organizationId, organizationName, access: granted }
        : null,
    [granted, organizationName, userId, organizationId],
  );
}

/** The active workspace and current grants, or null while there are none to use. */
export function useWorkspaceContext(): CollaborationContext | null {
  const context = useDraftContext();
  const { isSuccess } = useWorkspacePermissions();
  return isSuccess ? context : null;
}

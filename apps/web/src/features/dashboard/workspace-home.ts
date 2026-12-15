import type { CollaborationContext } from '../collaboration/collaboration-access';
import { homeOptions } from '../settings/queries';

/** Keyed by role too, because the answer depends on what the role may read. */
export function workspaceHomeOptions(context: CollaborationContext) {
  const options = homeOptions(context);
  return {
    ...options,
    queryKey: [
      ...options.queryKey,
      context.access.role.id,
      ...context.access.permissions,
    ],
  };
}

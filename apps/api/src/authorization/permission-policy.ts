import type { PermissionKey, RoleKey } from '@crm/contracts';

export type RoleAuthority = {
  key: RoleKey;
  permissions: readonly PermissionKey[];
};
/** Assignment hierarchy is centralized; endpoints authorize using permission grants. */
export function canManageRole(actor: RoleAuthority, target: RoleKey): boolean {
  if (actor.key === 'OWNER')
    return (
      !['OWNER', 'ADMIN'].includes(target) ||
      actor.permissions.includes('roles.manage')
    );
  return (
    actor.key === 'ADMIN' && ['MANAGER', 'MEMBER', 'VIEWER'].includes(target)
  );
}
export function canAssignRole(
  actor: RoleAuthority,
  target: RoleAuthority,
): boolean {
  return (
    canManageRole(actor, target.key) &&
    target.permissions.every((permission) =>
      actor.permissions.includes(permission),
    )
  );
}

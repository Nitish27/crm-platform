import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_KEYS,
  ROLE_KEYS,
} from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';

export async function createDefaultRoles(
  tx: Prisma.TransactionClient,
  organizationId: string,
) {
  const permissions = await tx.permission.findMany({
    where: { key: { in: [...PERMISSION_KEYS] } },
  });
  if (permissions.length !== PERMISSION_KEYS.length)
    throw new Error('Permission migration is required');
  const roles = [];
  for (const key of ROLE_KEYS) {
    const role = await tx.role.create({
      data: { organizationId, key, name: key[0]! + key.slice(1).toLowerCase() },
    });
    await tx.rolePermission.createMany({
      data: permissions
        .filter((permission) =>
          DEFAULT_ROLE_PERMISSIONS[key].some(
            (grant) => grant === permission.key,
          ),
        )
        .map((permission) => ({
          organizationId,
          roleId: role.id,
          permissionId: permission.id,
        })),
    });
    roles.push(role);
  }
  return roles;
}

import type { CrmOwnerFilter } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { scopedOrganization } from '../authorization/authorization.service.js';

export type OwnerView = { id: string; name: string };

export function ownerPredicate(
  context: TenantContext,
  filter?: CrmOwnerFilter,
) {
  if (filter === 'mine') return { ownerMembershipId: context.membershipId };
  if (filter === 'unassigned') return { ownerMembershipId: null };
  return {};
}

export async function ownersFor(
  db: Prisma.TransactionClient,
  context: TenantContext,
  rows: { ownerMembershipId: string | null }[],
) {
  const ids = [
    ...new Set(
      rows.flatMap((row) =>
        row.ownerMembershipId ? [row.ownerMembershipId] : [],
      ),
    ),
  ];
  const members = ids.length
    ? await db.organizationMembership.findMany({
        where: {
          id: { in: ids },
          organizationId: context.organizationId,
          organization: scopedOrganization(context, 'members.read'),
        },
        select: { id: true, user: { select: { name: true } } },
      })
    : [];
  const byId = new Map(
    members.map(({ id, user }) => [id, { id, name: user.name }]),
  );
  return (row: { ownerMembershipId: string | null }): OwnerView | null =>
    row.ownerMembershipId ? (byId.get(row.ownerMembershipId) ?? null) : null;
}

export async function ownerFor(
  db: Prisma.TransactionClient,
  context: TenantContext,
  row: { ownerMembershipId: string | null },
) {
  const lookup = await ownersFor(db, context, [row]);
  return lookup(row);
}

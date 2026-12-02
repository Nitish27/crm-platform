import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  OrganizationDirectoryQuery,
  OrganizationSummary,
  OrganizationView,
} from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { AuthError } from '../auth/auth-error.js';
import { scopedOrganization } from '../authorization/authorization.service.js';

const summaryInclude = {
  organization: true,
  role: true,
} satisfies Prisma.OrganizationMembershipInclude;
type Membership = Prisma.OrganizationMembershipGetPayload<{
  include: typeof summaryInclude;
}>;
export function presentOrganization(row: Membership): OrganizationSummary {
  return {
    id: row.organizationId,
    name: row.organization.name,
    slug: row.organization.slug,
    ...(row.organization.suspendedAt && {
      suspendedAt: row.organization.suspendedAt.toISOString(),
    }),
    membership: {
      id: row.id,
      joinedAt: row.createdAt.toISOString(),
      role: { key: row.role.key, name: row.role.name },
    },
  };
}
export type TenantContext = Readonly<{
  organizationId: string;
  membershipId: string;
  userId: string;
}>;

@Injectable()
export class OrganizationsRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async membership(
    userId: string,
    organizationId: string,
    tx = this.database.client,
  ) {
    return tx.organizationMembership.findFirst({
      where: { userId, organizationId },
      include: summaryInclude,
    });
  }

  async directory(userId: string, query: OrganizationDirectoryQuery) {
    const where: Prisma.OrganizationMembershipWhereInput = {
      userId,
      ...(query.q
        ? {
            organization: {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' } },
                { slug: { contains: query.q, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
    const cursor = query.cursor
      ? await this.database.client.organizationMembership.findFirst({
          where: { ...where, id: query.cursor },
          select: { createdAt: true, id: true },
        })
      : null;
    if (query.cursor && !cursor)
      throw new AuthError('INVALID_INPUT', {
        cursor: 'This page is no longer available. Start from the first page.',
      });
    const [total, rows] = await Promise.all([
      this.database.client.organizationMembership.count({ where }),
      this.database.client.organizationMembership.findMany({
        where: {
          ...where,
          ...(cursor
            ? {
                OR: [
                  { createdAt: { gt: cursor.createdAt } },
                  { createdAt: cursor.createdAt, id: { gt: cursor.id } },
                ],
              }
            : {}),
        },
        include: summaryInclude,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      organizations: rows.slice(0, query.limit).map(presentOrganization),
      nextCursor: rows.length > query.limit ? rows[query.limit - 1]!.id : null,
    };
  }

  async view(context: TenantContext): Promise<OrganizationView> {
    // Repeat authorization in the data query; a guard result is never an unscoped ID grant.
    const row = await this.database.client.organizationMembership.findFirst({
      where: {
        id: context.membershipId,
        organizationId: context.organizationId,
        userId: context.userId,
        organization: scopedOrganization(context, 'organization.read'),
      },
      include: {
        ...summaryInclude,
        organization: {
          include: { setting: true, _count: { select: { memberships: true } } },
        },
      },
    });
    if (!row) throw new NotFoundException();
    return {
      ...presentOrganization(row),
      createdAt: row.organization.createdAt.toISOString(),
      timeZone: row.organization.setting?.timeZone ?? 'UTC',
      defaultLocale: row.organization.setting?.defaultLocale ?? 'en',
      memberCount: row.organization._count.memberships,
    };
  }
}

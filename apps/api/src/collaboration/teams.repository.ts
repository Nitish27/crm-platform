import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CollaborationQuery, TeamView } from '@crm/contracts';
import type { Prisma, Team } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { AuthError } from '../auth/auth-error.js';
import { afterCursor, pageCursor } from './collaboration.repository.js';

export function presentTeam(
  row: Team & { _count: { members: number } },
): TeamView {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    createdAt: row.createdAt.toISOString(),
    memberCount: row._count.members,
  };
}
@Injectable()
export class TeamsRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}
  async list(context: TenantContext, query: CollaborationQuery) {
    await this.authorization.require(context, 'teams.read');
    const where: Prisma.TeamWhereInput = {
      organizationId: context.organizationId,
      organization: scopedOrganization(context, 'teams.read'),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const cursor = query.cursor
      ? await this.database.client.team.findFirst({
          where: { ...where, id: query.cursor },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor)
      throw new AuthError('INVALID_INPUT', {
        cursor: 'This page is no longer available. Start from the first page.',
      });
    const [total, rows] = await Promise.all([
      this.database.client.team.count({ where }),
      this.database.client.team.findMany({
        where: { AND: [where, afterCursor(cursor)] },
        include: { _count: { select: { members: true } } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      teams: rows.slice(0, query.limit).map(presentTeam),
    };
  }
  async detail(context: TenantContext, id: string) {
    await this.authorization.require(context, 'teams.read');
    const row = await this.database.client.team.findFirst({
      where: {
        id,
        organizationId: context.organizationId,
        organization: scopedOrganization(context, 'teams.read'),
      },
      include: { _count: { select: { members: true } } },
    });
    if (!row) throw new NotFoundException();
    return { team: presentTeam(row) };
  }
  async members(
    context: TenantContext,
    teamId: string,
    query: CollaborationQuery,
  ) {
    await this.detail(context, teamId);
    const where: Prisma.TeamMembershipWhereInput = {
      organizationId: context.organizationId,
      teamId,
      team: {
        organizationId: context.organizationId,
        organization: scopedOrganization(context, 'teams.read'),
      },
      membership: {
        organizationId: context.organizationId,
        ...(query.q
          ? {
              user: {
                OR: [
                  { name: { contains: query.q, mode: 'insensitive' } },
                  { email: { contains: query.q, mode: 'insensitive' } },
                ],
              },
            }
          : {}),
      },
    };
    const cursor = query.cursor
      ? await this.database.client.teamMembership.findFirst({
          where: { ...where, id: query.cursor },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor)
      throw new AuthError('INVALID_INPUT', {
        cursor: 'This page is no longer available. Start from the first page.',
      });
    const [total, rows] = await Promise.all([
      this.database.client.teamMembership.count({ where }),
      this.database.client.teamMembership.findMany({
        where: { ...where, ...afterCursor(cursor) },
        include: {
          membership: {
            include: {
              user: { select: { name: true, email: true } },
              role: { select: { name: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      members: rows
        .slice(0, query.limit)
        .map((row) => ({
          membershipId: row.organizationMembershipId,
          name: row.membership.user.name,
          email: row.membership.user.email,
          role: row.membership.role.name,
          joinedAt: row.createdAt.toISOString(),
        })),
    };
  }
}

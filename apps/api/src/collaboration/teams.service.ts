import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { TeamInput } from '@crm/contracts';
import { Prisma } from '../generated/prisma/client.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { CollaborationError } from '../authorization/collaboration-error.js';
import { presentTeam } from './teams.repository.js';
import { writeAudit } from '../audit/audit-writer.js';

@Injectable()
export class TeamsService {
  constructor(
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}
  private async conflict<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new CollaborationError('TEAM_NAME_UNAVAILABLE');
      throw error;
    }
  }
  private async team(
    tx: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    const row = await tx.team.findFirst({
      where: { organizationId, id },
      include: { _count: { select: { members: true } } },
    });
    if (!row) throw new NotFoundException();
    return row;
  }
  async create(scope: CollaborationScope, input: TeamInput) {
    return this.conflict(() =>
      this.transactions.run(scope, 'teams.create', async (tx) => {
        const team = await tx.team.create({
          data: { organizationId: scope.tenant.organizationId, ...input },
          include: { _count: { select: { members: true } } },
        });
        await writeAudit(tx, {
          organizationId: scope.tenant.organizationId,
          actorUserId: scope.account.userId,
          action: 'team.created',
          resourceId: team.id,
          resourceLabel: team.name,
        });
        return { team: presentTeam(team) };
      }),
    );
  }
  async update(scope: CollaborationScope, id: string, input: TeamInput) {
    return this.conflict(() =>
      this.transactions.run(scope, 'teams.update', async (tx) => {
        const before = await this.team(tx, scope.tenant.organizationId, id);
        await tx.team.updateMany({
          where: { id, organizationId: scope.tenant.organizationId },
          data: input,
        });
        const fields = (['name', 'description'] as const).filter(
          (key) => (before[key] ?? '') !== input[key],
        );
        if (fields.length)
          await writeAudit(tx, {
            organizationId: scope.tenant.organizationId,
            actorUserId: scope.account.userId,
            action: 'team.updated',
            resourceId: id,
            resourceLabel: input.name,
            metadata: { fields },
          });
        return {
          team: presentTeam(
            await this.team(tx, scope.tenant.organizationId, id),
          ),
        };
      }),
    );
  }
  async remove(scope: CollaborationScope, id: string) {
    return this.transactions.run(scope, 'teams.delete', async (tx) => {
      const team = await this.team(tx, scope.tenant.organizationId, id);
      await tx.team.deleteMany({
        where: { id, organizationId: scope.tenant.organizationId },
      });
      await writeAudit(tx, {
        organizationId: scope.tenant.organizationId,
        actorUserId: scope.account.userId,
        action: 'team.deleted',
        resourceId: id,
        resourceLabel: team.name,
      });
      return { ok: true as const };
    });
  }
  async member(
    scope: CollaborationScope,
    teamId: string,
    membershipId: string,
    add: boolean,
  ) {
    return this.transactions.run(scope, 'teams.update', async (tx) => {
      const team = await this.team(tx, scope.tenant.organizationId, teamId);
      const member = await tx.organizationMembership.findFirst({
        where: {
          id: membershipId,
          organizationId: scope.tenant.organizationId,
        },
        select: { id: true, userId: true, user: { select: { name: true } } },
      });
      if (!member) throw new NotFoundException();
      let changed: boolean;
      if (add) {
        const existing = await tx.teamMembership.findFirst({
          where: {
            organizationId: scope.tenant.organizationId,
            teamId,
            organizationMembershipId: membershipId,
          },
          select: { id: true },
        });
        changed = !existing;
        await tx.teamMembership.upsert({
          where: {
            teamId_organizationMembershipId: {
              teamId,
              organizationMembershipId: membershipId,
            },
          },
          create: {
            organizationId: scope.tenant.organizationId,
            teamId,
            organizationMembershipId: membershipId,
          },
          update: {},
        });
        if (!existing && member.userId !== scope.account.userId) {
          const preference = await tx.userPreference.findUnique({
            where: { userId: member.userId },
            select: { teamNotifications: true },
          });
          if (preference?.teamNotifications !== false)
            await tx.notification.create({
              data: {
                organizationId: scope.tenant.organizationId,
                userId: member.userId,
                recipientMembershipId: membershipId,
                teamId,
              },
            });
        }
      } else {
        const removed = await tx.teamMembership.deleteMany({
          where: {
            organizationId: scope.tenant.organizationId,
            teamId,
            organizationMembershipId: membershipId,
          },
        });
        changed = removed.count > 0;
      }
      if (changed)
        await writeAudit(tx, {
          organizationId: scope.tenant.organizationId,
          actorUserId: scope.account.userId,
          action: add ? 'team.member_added' : 'team.member_removed',
          resourceId: teamId,
          resourceLabel: `${team.name} · ${member.user.name}`,
        });
      return { ok: true as const };
    });
  }
}

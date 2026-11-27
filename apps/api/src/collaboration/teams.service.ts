import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { TeamInput } from '@crm/contracts';
import { Prisma } from '../generated/prisma/client.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { CollaborationError } from '../authorization/collaboration-error.js';
import { presentTeam } from './teams.repository.js';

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
      this.transactions.run(scope, 'teams.create', async (tx) => ({
        team: presentTeam(
          await tx.team.create({
            data: { organizationId: scope.tenant.organizationId, ...input },
            include: { _count: { select: { members: true } } },
          }),
        ),
      })),
    );
  }
  async update(scope: CollaborationScope, id: string, input: TeamInput) {
    return this.conflict(() =>
      this.transactions.run(scope, 'teams.update', async (tx) => {
        await this.team(tx, scope.tenant.organizationId, id);
        await tx.team.updateMany({
          where: { id, organizationId: scope.tenant.organizationId },
          data: input,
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
      await this.team(tx, scope.tenant.organizationId, id);
      await tx.team.deleteMany({
        where: { id, organizationId: scope.tenant.organizationId },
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
      await this.team(tx, scope.tenant.organizationId, teamId);
      const member = await tx.organizationMembership.findFirst({
        where: {
          id: membershipId,
          organizationId: scope.tenant.organizationId,
        },
        select: { id: true, userId: true },
      });
      if (!member) throw new NotFoundException();
      if (add) {
        const existing = await tx.teamMembership.findFirst({
          where: {
            organizationId: scope.tenant.organizationId,
            teamId,
            organizationMembershipId: membershipId,
          },
          select: { id: true },
        });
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
      } else
        await tx.teamMembership.deleteMany({
          where: {
            organizationId: scope.tenant.organizationId,
            teamId,
            organizationMembershipId: membershipId,
          },
        });
      return { ok: true as const };
    });
  }
}

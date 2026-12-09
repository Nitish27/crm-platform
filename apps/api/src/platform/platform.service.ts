import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  PLATFORM_ACTIONS,
  type PlatformAction,
  type PlatformDirectoryQuery,
  type PlatformOverview,
  type PlatformWorkspaceDetail,
} from '@crm/contracts';
import { writeAudit } from '../audit/audit-writer.js';
import { lockAccount } from '../auth/auth-transactions.js';
import type { SessionContext } from '../auth/session.service.js';
import { lockOrganization } from '../authorization/collaboration-transactions.js';
import { BillingService } from '../billing/billing.service.js';
import { activePlan } from '../billing/entitlements.js';
import { SafeProblem } from '../common/safe-problem.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { PlatformAccess } from './platform-access.js';
import {
  presentWorkspace,
  queueCounts,
  recentPlatformActivity,
  workspaceInclude,
} from './platform-read.js';

const PAGE_SIZE = 20;
const DAY_MS = 86_400_000;
const unavailable = () =>
  new SafeProblem(
    'PLATFORM_ACTION_UNAVAILABLE',
    409,
    'This action is unavailable for the current workspace state.',
  );

@Injectable()
export class PlatformService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PlatformAccess) private readonly access: PlatformAccess,
    @Inject(BillingService) private readonly billing: BillingService,
  ) {}

  private read<T>(
    account: SessionContext,
    query: (db: Prisma.TransactionClient) => Promise<T>,
  ) {
    this.access.require(account, 'SUPPORT');
    return this.database.client.$transaction(
      async (db) => {
        await this.access.verify(db, account, 'SUPPORT');
        return query(db);
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  overview(account: SessionContext): Promise<PlatformOverview> {
    return this.read(account, async (db) => {
      const now = new Date();
      const paid = {
        status: { in: ['ACTIVE', 'TRIALING'] },
        cycle: { not: null },
        currentPeriodEnd: { gt: now },
      };
      return {
        workspaces: await db.organization.count(),
        suspended: await db.organization.count({
          where: { suspendedAt: { not: null } },
        }),
        newWorkspaces30d: await db.organization.count({
          where: { createdAt: { gte: new Date(now.getTime() - 30 * DAY_MS) } },
        }),
        subscriptions: await db.workspaceBilling.count({ where: paid }),
        trials: await db.workspaceBilling.count({
          where: {
            trialEndsAt: { gt: now },
            OR: [{ currentPeriodEnd: null }, { cycle: null }, { NOT: paid }],
          },
        }),
        queues: await queueCounts(db),
        activity: await recentPlatformActivity(db),
      };
    });
  }

  directory(account: SessionContext, input: PlatformDirectoryQuery) {
    return this.read(account, async (db) => {
      const where: Prisma.OrganizationWhereInput = {
        ...(input.state !== 'all' && {
          suspendedAt: input.state === 'active' ? null : { not: null },
        }),
        ...(input.q && {
          OR: [
            { name: { contains: input.q, mode: 'insensitive' } },
            { slug: { contains: input.q, mode: 'insensitive' } },
          ],
        }),
      };
      if (input.cursor) {
        const anchor = await db.organization.findFirst({
          where: { ...where, id: input.cursor },
          select: { id: true },
        });
        if (!anchor)
          throw new SafeProblem(
            'PLATFORM_CONFLICT',
            409,
            'The workspace list changed. Return to the first page.',
          );
      }
      const rows = await db.organization.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...(input.cursor && { cursor: { id: input.cursor }, skip: 1 }),
        take: PAGE_SIZE + 1,
        include: workspaceInclude,
      });
      const page = rows.slice(0, PAGE_SIZE);
      const now = new Date();
      return {
        workspaces: page.map((row) =>
          presentWorkspace(row, now, this.billing.canRefresh(row.billing)),
        ),
        nextCursor: rows.length > PAGE_SIZE ? page[PAGE_SIZE - 1]!.id : null,
      };
    });
  }

  workspace(
    account: SessionContext,
    organizationId: string,
  ): Promise<PlatformWorkspaceDetail> {
    return this.read(account, async (db) => {
      const row = await db.organization.findUnique({
        where: { id: organizationId },
        include: workspaceInclude,
      });
      if (!row) throw new NotFoundException();
      return {
        workspace: presentWorkspace(
          row,
          new Date(),
          this.billing.canRefresh(row.billing),
        ),
        queues: await queueCounts(db, row.id),
        activity: await recentPlatformActivity(db, row.id),
      };
    });
  }

  action(
    account: SessionContext,
    organizationId: string,
    input: PlatformAction,
  ) {
    this.access.require(account, 'ADMIN');
    return this.database.client.$transaction(async (db) => {
      await lockAccount(db, account.userId);
      await this.access.verify(db, account, 'ADMIN');
      await lockOrganization(db, organizationId);
      await this.access.verify(db, account, 'ADMIN');
      const row = await db.organization.findUniqueOrThrow({
        where: { id: organizationId },
        include: { billing: true },
      });
      if (row.operationsRevision !== input.revision)
        throw new SafeProblem(
          'PLATFORM_CONFLICT',
          409,
          'The workspace changed. Reload its details and review the action again.',
        );
      const now = new Date();
      const state = await this.applyAction(db, row, input, now);
      await db.organization.update({
        where: { id: organizationId },
        data: { ...state, operationsRevision: { increment: 1 } },
      });
      await writeAudit(db, {
        organizationId,
        actorUserId: account.userId,
        action: PLATFORM_ACTIONS[input.intent],
        resourceId: organizationId,
        resourceLabel: 'Workspace operations',
        metadata: { platformReason: input.reason },
      });
      return { ok: true as const };
    });
  }

  private async applyAction(
    db: Prisma.TransactionClient,
    row: Prisma.OrganizationGetPayload<{ include: { billing: true } }>,
    { intent }: PlatformAction,
    now: Date,
  ): Promise<Prisma.OrganizationUpdateInput> {
    switch (intent) {
      case 'SUSPEND':
      case 'RESTORE': {
        const suspend = intent === 'SUSPEND';
        if (Boolean(row.suspendedAt) === suspend) throw unavailable();
        return { suspendedAt: suspend ? now : null };
      }
      case 'PAUSE_REPORTS':
      case 'RESUME_REPORTS': {
        const pause = intent === 'PAUSE_REPORTS';
        if (row.reportsPaused === pause) throw unavailable();
        return { reportsPaused: pause };
      }
      case 'PAUSE_WEBHOOKS':
      case 'RESUME_WEBHOOKS': {
        const pause = intent === 'PAUSE_WEBHOOKS';
        if (row.webhooksPaused === pause) throw unavailable();
        return { webhooksPaused: pause };
      }
      case 'EXTEND_TRIAL':
        if (
          !row.billing ||
          row.billing.trialExtendedAt ||
          activePlan(row.billing, now).source !== 'TRIAL'
        )
          throw unavailable();
        await db.workspaceBilling.update({
          where: { organizationId: row.id },
          data: {
            trialExtendedAt: now,
            trialEndsAt: new Date(
              row.billing.trialEndsAt.getTime() + 7 * DAY_MS,
            ),
          },
        });
        return {};
      case 'REFRESH_SUBSCRIPTION':
        if (
          !row.billing ||
          !(await this.billing.refreshWorkspaceSubscription(db, row.billing))
        )
          throw unavailable();
        return {};
    }
  }
}

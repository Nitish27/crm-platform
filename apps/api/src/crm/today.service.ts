import { Inject, Injectable } from '@nestjs/common';
import {
  TODAY_DEAL_LIMIT,
  TODAY_MEETING_LIMIT,
  TODAY_TASK_LIMIT,
  type Today,
} from '@crm/contracts';
import {
  activityDisplay,
  presentActivities,
} from '../activities/activity-presenter.js';
import { activityScope } from '../activities/activity-scope.js';
import { dayBounds, workspaceDay } from '../activities/workspace-day.js';
import {
  AuthorizationService,
  roleAuthority,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import {
  collectDealSignals,
  dealSignalDates,
  overdueDealTask,
  signalWeights,
} from './deal-signals.js';
import { dealLocation, presentDeals } from './deals.presenter.js';
import { readableDeal } from './deals.repository.js';

type Currency = NonNullable<Today['deals']>['currency'];

function mostCommon(currencies: string[]) {
  const counts = new Map<string, number>();
  for (const currency of currencies)
    counts.set(currency, (counts.get(currency) ?? 0) + 1);
  const [first] = [...counts].sort(([, a], [, b]) => b - a);
  return (first?.[0] ?? null) as Currency;
}

type WorkspaceDay = Awaited<ReturnType<typeof workspaceDay>>;

@Injectable()
export class TodayService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  async read(context: TenantContext): Promise<Today> {
    const actor = await this.authorization.require(
      context,
      'organization.read',
    );
    const { permissions } = roleAuthority(actor.role);
    const db = this.database.client;
    const day = await workspaceDay(db, context.organizationId);
    const [tasks, deals, meetings] = await Promise.all([
      permissions.includes('activities.read')
        ? this.tasks(db, context, day)
        : null,
      permissions.includes('deals.read') &&
      permissions.includes('pipelines.read')
        ? this.deals(db, context, day)
        : null,
      permissions.includes('integrations.read')
        ? this.meetings(db, context, day)
        : null,
    ]);
    return { date: day.day, tasks, deals, meetings };
  }

  private async tasks(
    db: Prisma.TransactionClient,
    context: TenantContext,
    { date }: WorkspaceDay,
  ): Promise<Today['tasks']> {
    const mine: Prisma.RecordActivityWhereInput = {
      ...activityScope(context),
      kind: 'TASK',
      assigneeMembershipId: context.membershipId,
      completedAt: null,
    };
    const [overdueCount, todayCount, rows] = await Promise.all([
      db.recordActivity.count({ where: { ...mine, dueDate: { lt: date } } }),
      db.recordActivity.count({ where: { ...mine, dueDate: date } }),
      db.recordActivity.findMany({
        where: { ...mine, dueDate: { lte: date } },
        include: activityDisplay,
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        take: TODAY_TASK_LIMIT,
      }),
    ]);
    return {
      overdueCount,
      todayCount,
      items: await presentActivities(db, context, rows),
    };
  }

  private async deals(
    db: Prisma.TransactionClient,
    context: TenantContext,
    { date }: WorkspaceDay,
  ): Promise<Today['deals']> {
    const dates = dealSignalDates(date);
    const overdueTask = overdueDealTask(context, dates.today);
    const scope = readableDeal(context);
    const where: Prisma.DealWhereInput = {
      AND: [
        scope,
        { stage: { kind: 'OPEN' } },
        {
          OR: [
            { ownerMembershipId: context.membershipId },
            { ownerMembershipId: null },
          ],
        },
        {
          OR: [
            { expectedCloseDate: { lt: dates.today } },
            { expectedCloseDate: null },
            { amount: null },
            { ownerMembershipId: null },
            { updatedAt: { lte: dates.stale } },
            { recordActivities: { some: overdueTask } },
          ],
        },
      ],
    };
    const [recent, total, rows] = await Promise.all([
      db.deal.findMany({
        where: scope,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 50,
        select: { currency: true },
      }),
      db.deal.count({ where }),
      db.deal.findMany({
        where,
        include: {
          ...dealLocation,
          recordActivities: {
            where: overdueTask,
            take: 1,
            select: { id: true },
          },
        },
        orderBy: [
          { expectedCloseDate: { sort: 'asc', nulls: 'last' } },
          { updatedAt: 'asc' },
          { id: 'asc' },
        ],
        take: TODAY_DEAL_LIMIT,
      }),
    ]);
    const views = await presentDeals(db, context, rows);
    return {
      currency: mostCommon(recent.map(({ currency }) => currency)),
      total,
      items: rows.flatMap((row, index) => {
        const [signal] = collectDealSignals(row, dates).sort(
          (a, b) => signalWeights[b] - signalWeights[a],
        );
        const deal = views[index];
        return signal && deal ? [{ deal, signal }] : [];
      }),
    };
  }

  private async meetings(
    db: Prisma.TransactionClient,
    context: TenantContext,
    { day, timeZone }: WorkspaceDay,
  ): Promise<Today['meetings']> {
    const contacts = {
      organization: scopedOrganization(context, 'contacts.read'),
    };
    const rows = await db.calendarMeeting.findMany({
      where: {
        organizationId: context.organizationId,
        organization: scopedOrganization(context, 'integrations.read'),
        cancelledAt: null,
        startsAt: dayBounds(timeZone, day),
        OR: [{ contactId: null }, { contact: contacts }],
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        contact: { select: { id: true, firstName: true, lastName: true } },
      },
      take: TODAY_MEETING_LIMIT,
    });
    return rows.map(({ contact, startsAt, endsAt, ...row }) => ({
      ...row,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      contact: contact && {
        id: contact.id,
        name: [contact.firstName, contact.lastName].filter(Boolean).join(' '),
      },
    }));
  }
}

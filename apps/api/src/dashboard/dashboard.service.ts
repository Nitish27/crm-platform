import { Inject, Injectable } from '@nestjs/common';
import type {
  DashboardAttentionQuery,
  DashboardFilters,
  DashboardForecastQuery,
  DashboardOptions,
  DashboardQuery,
  DashboardRecordsQuery,
  DashboardSummary,
  DashboardTeam,
  PermissionKey,
} from '@crm/contracts';
import { workspaceDay } from '../activities/workspace-day.js';
import {
  AuthorizationService,
  roleAuthority,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import { CollaborationError } from '../authorization/collaboration-error.js';
import { readableDeal } from '../crm/deals.repository.js';
import { salesGrants } from '../crm/sales-access.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { dealsNeedingAttention } from './dashboard-attention.js';
import { leadPerformance, leadSummary } from './dashboard-leads.js';
import { comparisonPeriod, resolvePeriod } from './dashboard-period.js';
import { dashboardRecords, isDealSet } from './dashboard-records.js';
import {
  pipelineHealth,
  salesForecast,
  salesSummary,
} from './dashboard-sales.js';
import type { DashboardActor, DashboardScope } from './dashboard-scope.js';
import { taskSummary } from './dashboard-tasks.js';
import { teamPerformance } from './dashboard-team.js';

const MAX_CHOICES = 500;

/** The currencies deals use, the most common first. */
async function usedCurrencies(
  db: Prisma.TransactionClient,
  context: TenantContext,
) {
  const rows = await db.deal.groupBy({
    by: ['currency'],
    where: readableDeal(context),
    _count: { _all: true },
    orderBy: [{ _count: { currency: 'desc' } }, { currency: 'asc' }],
  });
  return rows.map(({ currency, _count }) => ({
    code: currency as DashboardOptions['currencies'][number]['code'],
    deals: _count._all,
  }));
}

function periodsFor(query: DashboardQuery, today: string) {
  const period = resolvePeriod(query, today);
  return { period, comparison: comparisonPeriod(period, query.compare) };
}

@Injectable()
export class DashboardService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  async options(context: TenantContext): Promise<DashboardOptions> {
    const { db, permissions, timeZone, today } = await this.actor(context, []);
    const { organizationId } = context;
    const can = (key: PermissionKey) => permissions.includes(key);
    const within = (grant: PermissionKey) => ({
      organizationId,
      organization: scopedOrganization(context, grant),
    });
    const named = {
      select: { id: true, name: true },
      orderBy: [{ name: 'asc' as const }, { id: 'asc' as const }],
      take: MAX_CHOICES,
    };
    const readsDeals = can('deals.read') && can('pipelines.read');
    const [currencies, pipelines, teams, members, lead] = await Promise.all([
      readsDeals ? usedCurrencies(db, context) : [],
      can('pipelines.read')
        ? db.salesPipeline.findMany({
            where: within('pipelines.read'),
            ...named,
          })
        : [],
      can('teams.read')
        ? db.team.findMany({ where: within('teams.read'), ...named })
        : [],
      can('members.read')
        ? db.organizationMembership.findMany({
            where: within('members.read'),
            select: { id: true, user: { select: { name: true } } },
            orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
            take: MAX_CHOICES,
          })
        : [],
      can('leads.read')
        ? db.lead.findFirst({
            where: within('leads.read'),
            select: { id: true },
          })
        : null,
    ]);
    return {
      today,
      timeZone,
      currency: currencies[0]?.code ?? null,
      currencies,
      pipelines,
      teams,
      owners: members.map(({ id, user }) => ({ id, name: user.name })),
      hasDeals: readsDeals ? currencies.length > 0 : null,
      hasLeads: can('leads.read') ? lead !== null : null,
    };
  }

  summary(context: TenantContext, query: DashboardQuery) {
    return this.read(
      context,
      [],
      query,
      async (scope): Promise<DashboardSummary> => {
        const { period, comparison } = periodsFor(query, scope.today);
        const can = (grants: readonly PermissionKey[]) =>
          grants.every((grant) => scope.permissions.includes(grant));
        const deals = can(salesGrants)
          ? await salesSummary(scope, period, comparison)
          : null;
        const leads = can(['leads.read'])
          ? await leadSummary(scope, period, comparison)
          : null;
        const tasks = can(['activities.read'])
          ? await taskSummary(scope, period, comparison)
          : null;
        return {
          period,
          comparison,
          currency: scope.currency,
          deals,
          leads,
          tasks,
        };
      },
    );
  }

  pipeline(context: TenantContext, filters: DashboardFilters) {
    return this.read(context, salesGrants, filters, pipelineHealth);
  }

  forecast(context: TenantContext, query: DashboardForecastQuery) {
    return this.read(context, salesGrants, query, (scope) =>
      salesForecast(scope, query.horizon),
    );
  }

  leads(context: TenantContext, query: DashboardQuery) {
    return this.read(context, ['leads.read'], query, (scope) => {
      const { period, comparison } = periodsFor(query, scope.today);
      return leadPerformance(scope, period, comparison);
    });
  }

  team(context: TenantContext, query: DashboardQuery) {
    return this.read(
      context,
      ['members.read', ...salesGrants],
      query,
      async (scope): Promise<DashboardTeam> => {
        const periods = periodsFor(query, scope.today);
        return {
          ...periods,
          currency: scope.currency,
          ...(await teamPerformance(scope, periods.period)),
        };
      },
    );
  }

  async attention(context: TenantContext, query: DashboardAttentionQuery) {
    const grants = ['deals.read', 'pipelines.read'] as const;
    return dealsNeedingAttention(await this.actor(context, grants), query);
  }

  async records(context: TenantContext, query: DashboardRecordsQuery) {
    const grants = isDealSet(query.set)
      ? salesGrants
      : query.set === 'with_deal' || query.set === 'won_lead'
        ? (['leads.read', ...salesGrants] as const)
        : (['leads.read'] as const);
    const actor = await this.actor(context, grants);
    return dashboardRecords(await this.scope(actor, query), query);
  }

  private async actor(
    context: TenantContext,
    grants: readonly PermissionKey[],
    db: Prisma.TransactionClient = this.database.client,
  ): Promise<DashboardActor> {
    const member = await this.authorization.require(
      context,
      'organization.read',
      db,
    );
    const { permissions } = roleAuthority(member.role);
    if (!grants.every((grant) => permissions.includes(grant)))
      throw new CollaborationError('FORBIDDEN');
    const { timeZone, day } = await workspaceDay(db, context.organizationId);
    return { db, context, permissions, timeZone, today: day };
  }

  private async scope(
    actor: DashboardActor,
    filters: DashboardFilters,
  ): Promise<DashboardScope> {
    const currency =
      filters.currency ??
      (await usedCurrencies(actor.db, actor.context))[0]?.code ??
      null;
    return { ...actor, filters, currency };
  }

  /** One snapshot for each widget, so its numbers always agree. */
  private read<T>(
    context: TenantContext,
    grants: readonly PermissionKey[],
    filters: DashboardFilters,
    action: (scope: DashboardScope) => Promise<T>,
  ) {
    return this.database.client.$transaction(
      async (db) => {
        // Compiling a query takes longer than running any of these.
        await db.$executeRaw`SET LOCAL jit = off`;
        const actor = await this.actor(context, grants, db);
        return action(await this.scope(actor, filters));
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}

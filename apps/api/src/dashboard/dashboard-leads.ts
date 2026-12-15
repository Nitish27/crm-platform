import {
  DASHBOARD_LEAD_SETS,
  type DashboardLeads,
  type DashboardLeadSet,
  type DashboardPeriod,
  type DashboardSummary,
} from '@crm/contracts';
import { salesGrants } from '../crm/sales-access.js';
import { Prisma } from '../generated/prisma/client.js';
import { eachDay } from './dashboard-period.js';
import {
  decimal,
  granted,
  leadStep,
  leadsFrom,
  percent,
  sourceKey,
  type DashboardScope,
} from './dashboard-scope.js';

const MAX_SOURCES = 8;
const { sql } = Prisma;
type SourceRow = Record<DashboardLeadSet, number> & {
  source: string;
  disqualified: number;
  wonAmount: string;
};

/** One row for each source, following the same leads through every step. */
function leadsBySource(scope: DashboardScope, period: DashboardPeriod) {
  const { context, currency } = scope;
  const steps = DASHBOARD_LEAD_SETS.map(
    (step) =>
      sql`(count(*) FILTER (WHERE ${leadStep(context, step)}))::int AS "${Prisma.raw(step)}"`,
  );
  return scope.db.$queryRaw<SourceRow[]>`
    SELECT
      min(btrim(l."source")) AS "source",
      ${Prisma.join(steps)},
      (count(*) FILTER (WHERE l."status" = 'DISQUALIFIED'))::int AS "disqualified",
      coalesce(sum((
        SELECT sum(won_deal."amount")
        FROM "Deal" won_deal
        JOIN "SalesStage" won_stage
          ON won_stage."organizationId" = won_deal."organizationId"
          AND won_stage."pipelineId" = won_deal."pipelineId"
          AND won_stage."id" = won_deal."stageId"
        WHERE won_deal."organizationId" = l."organizationId"
          AND won_deal."contactId" = l."convertedContactId"
          AND won_deal."currency" = ${currency ?? ''}
          AND won_stage."kind" = 'WON'
          AND l."status" = 'CONVERTED'
          AND ${granted(context, salesGrants)}
      )), 0)::text AS "wonAmount"
    ${leadsFrom(scope, period)}
    GROUP BY ${sourceKey}`;
}

export async function leadPerformance(
  scope: DashboardScope,
  period: DashboardPeriod,
  comparison: DashboardPeriod | null,
): Promise<DashboardLeads> {
  const canReadDeals = salesGrants.every((grant) =>
    scope.permissions.includes(grant),
  );
  const rows = await leadsBySource(scope, period);
  const previous = comparison && (await leadsBySource(scope, comparison));
  const count = (from: SourceRow[], key: DashboardLeadSet | 'disqualified') =>
    from.reduce((value, row) => value + row[key], 0);
  const steps = canReadDeals
    ? DASHBOARD_LEAD_SETS
    : DASHBOARD_LEAD_SETS.slice(0, 4);
  const ranked = rows.sort(
    (a, b) => b.created - a.created || a.source.localeCompare(b.source),
  );
  return {
    period,
    comparison,
    currency: scope.currency,
    funnel: steps.map((step) => ({
      step,
      count: count(rows, step),
      previous: previous && count(previous, step),
    })),
    disqualified: count(rows, 'disqualified'),
    sources: ranked.slice(0, MAX_SOURCES).map((row) => ({
      source: row.source,
      leads: row.created,
      qualified: row.qualified,
      converted: row.converted,
      won: canReadDeals ? row.won_lead : null,
      wonAmount: canReadDeals ? decimal(row.wonAmount).toFixed(2) : null,
    })),
    otherLeads: count(ranked.slice(MAX_SOURCES), 'created'),
  };
}

type LeadDay = { day: string; created: number; converted: number };
function leadsByDay(scope: DashboardScope, period: DashboardPeriod) {
  return scope.db.$queryRaw<LeadDay[]>`
    SELECT
      to_char(l."createdAt" AT TIME ZONE ${scope.timeZone}::text, 'YYYY-MM-DD') AS "day",
      count(*)::int AS "created",
      (count(*) FILTER (WHERE l."status" = 'CONVERTED'))::int AS "converted"
    ${leadsFrom(scope, period)}
    GROUP BY 1`;
}

export async function leadSummary(
  scope: DashboardScope,
  period: DashboardPeriod,
  comparison: DashboardPeriod | null,
): Promise<NonNullable<DashboardSummary['leads']>> {
  const rows = await leadsByDay(scope, period);
  const previous = comparison && (await leadsByDay(scope, comparison));
  const totals = (from: LeadDay[]) => {
    const created = from.reduce((value, row) => value + row.created, 0);
    const converted = from.reduce((value, row) => value + row.converted, 0);
    return { created, converted, conversionRate: percent(converted, created) };
  };
  const byDay = new Map(rows.map((row) => [row.day, row.created]));
  return {
    current: totals(rows),
    previous: previous && totals(previous),
    days: eachDay(period).map((date) => ({
      date,
      count: byDay.get(date) ?? 0,
    })),
  };
}

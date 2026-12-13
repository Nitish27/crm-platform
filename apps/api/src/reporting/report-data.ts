import {
  ACTIVITY_LABELS,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  REPORT_SOURCE_GRANTS,
  type ReportFilter,
  type ReportResult,
} from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

const day = (value: Date) => value.toISOString().slice(0, 10);
const MAX_ROWS = 100;
type Aggregate = Pick<ReportResult, 'dimension' | 'metrics' | 'rows'>;

export async function computeReport(
  db: Prisma.TransactionClient,
  context: TenantContext,
  filter: ReportFilter,
  now = new Date(),
): Promise<ReportResult> {
  const current = new Date(day(now) + 'T00:00:00.000Z');
  const from = new Date(current.getTime() - (filter.days - 1) * 86_400_000);
  const until = new Date(current.getTime() + 86_400_000);
  const period = { gte: from, lt: until };
  const scope = {
    organizationId: context.organizationId,
    AND: (['reports.read', ...REPORT_SOURCE_GRANTS[filter.kind]] as const).map(
      (grant) => ({
        organization: scopedOrganization(context, grant),
      }),
    ),
  };
  let data: Aggregate;
  switch (filter.kind) {
    case 'LEAD_SOURCE': {
      const groups = await db.lead.groupBy({
        by: ['source'],
        where: { ...scope, createdAt: period },
        _count: { _all: true },
        orderBy: [{ _count: { source: 'desc' } }, { source: 'asc' }],
        take: MAX_ROWS + 1,
      });
      data = {
        dimension: 'Source',
        metrics: ['Leads'],
        rows: groups.map(({ source, _count }) => ({
          label: source || 'No source recorded',
          values: [_count._all],
        })),
      };
      break;
    }
    case 'LEAD_CONVERSION': {
      const groups = await db.lead.groupBy({
        by: ['status'],
        where: { ...scope, createdAt: period },
        _count: { _all: true },
      });
      const counts = new Map(
        groups.map(({ status, _count }) => [status, _count._all]),
      );
      data = {
        dimension: 'Current lead status',
        metrics: ['Leads created in period'],
        rows: LEAD_STATUSES.map((status) => ({
          label: LEAD_STATUS_LABELS[status],
          values: [counts.get(status) ?? 0],
        })),
      };
      break;
    }
    case 'ACTIVITY': {
      const groups = await db.recordActivity.groupBy({
        by: ['kind'],
        where: { ...scope, createdAt: period },
        _count: { _all: true },
      });
      data = {
        dimension: 'Activity',
        metrics: ['Created'],
        rows: groups
          .map(({ kind, _count }) => ({
            label: ACTIVITY_LABELS[kind],
            values: [_count._all],
          }))
          .sort((left, right) => left.label.localeCompare(right.label)),
      };
      break;
    }
    case 'TEAM_DEALS':
      data = await teamDealOutcomes(db, scope, period);
      break;
  }
  return {
    ...filter,
    ...data,
    from: day(from),
    through: day(current),
    generatedAt: now.toISOString(),
    rows: data.rows.slice(0, MAX_ROWS),
    truncated: data.rows.length > MAX_ROWS,
  };
}

async function teamDealOutcomes(
  db: Prisma.TransactionClient,
  scope: {
    organizationId: string;
    AND: { organization: Prisma.OrganizationWhereInput }[];
  },
  period: { gte: Date; lt: Date },
): Promise<Aggregate> {
  const groups = await db.deal.groupBy({
    by: ['ownerMembershipId', 'stageId'],
    where: {
      ...scope,
      closedAt: period,
      stage: { kind: { in: ['WON', 'LOST'] } },
    },
    _count: { _all: true },
  });
  const stages = await db.salesStage.findMany({
    where: {
      organizationId: scope.organizationId,
      pipeline: scope,
      kind: { in: ['WON', 'LOST'] },
    },
    select: { id: true, kind: true },
  });
  const teams = await db.team.findMany({
    where: scope,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      name: true,
      members: { select: { organizationMembershipId: true } },
    },
  });
  const owners = new Map<string, string[]>();
  const rows = new Map<string, { label: string; values: [number, number] }>();
  for (const team of teams) {
    rows.set(team.id, { label: team.name, values: [0, 0] });
    for (const { organizationMembershipId: membershipId } of team.members) {
      const ids = owners.get(membershipId) ?? [];
      ids.push(team.id);
      owners.set(membershipId, ids);
    }
  }
  const unassigned = { label: 'No team', values: [0, 0] as [number, number] };
  const outcome = new Map(
    stages.map(({ id, kind }) => [id, kind === 'WON' ? 0 : 1] as const),
  );
  for (const group of groups) {
    const index = outcome.get(group.stageId);
    if (index === undefined) continue;
    const ids = group.ownerMembershipId
      ? owners.get(group.ownerMembershipId)
      : undefined;
    const targets = ids?.map((id) => rows.get(id)!) ?? [unassigned];
    for (const team of targets) team.values[index] += group._count._all;
  }
  return {
    dimension: 'Team',
    metrics: ['Won deals', 'Lost deals'],
    rows: [...rows.values(), unassigned].filter(({ values }) =>
      values.some(Boolean),
    ),
  };
}

import type { DashboardPeriod, DashboardTeam } from '@crm/contracts';
import { scopedOrganization } from '../authorization/authorization.service.js';

import {
  closedIn,
  dealsFrom,
  decimal,
  leadStep,
  leadsFrom,
  percent,
  tasksFrom,
  type DashboardScope,
} from './dashboard-scope.js';
import { completedIn, overdueOn } from './dashboard-tasks.js';

const MAX_MEMBERS = 500;
type Owned<T> = T & { ownerId: string };
const byOwner = <T>(rows: Owned<T>[]) =>
  new Map(rows.map((row) => [row.ownerId, row]));

/** Results for each member, credited to the current owner of each record. */
export async function teamPerformance(
  scope: DashboardScope,
  period: DashboardPeriod,
): Promise<Pick<DashboardTeam, 'members' | 'truncated'>> {
  const { db, context, filters, permissions } = scope;
  const { organizationId } = context;
  const id =
    filters.owner === 'mine' ? context.membershipId : (filters.owner ?? null);
  const readsLeads = permissions.includes('leads.read');
  const readsTasks = permissions.includes('activities.read');
  const members =
    id === 'unassigned'
      ? []
      : await db.organizationMembership.findMany({
          where: {
            organizationId,
            organization: scopedOrganization(context, 'members.read'),
            ...(id ? { id } : {}),
            ...(filters.teamId
              ? {
                  teamMemberships: {
                    some: {
                      teamId: filters.teamId,
                      organizationId,
                      team: {
                        organization: scopedOrganization(context, 'teams.read'),
                      },
                    },
                  },
                }
              : {}),
          },
          select: {
            id: true,
            user: { select: { name: true } },
            role: { select: { name: true } },
          },
          orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
          take: MAX_MEMBERS + 1,
        });
  const open = await db.$queryRaw<Owned<{ count: number; amount: string }>[]>`
      SELECT
        d."ownerMembershipId"::text AS "ownerId",
        count(*)::int AS "count",
        coalesce(sum(d."amount"), 0)::text AS "amount"
      ${dealsFrom(scope)}
        AND s."kind" = 'OPEN'
        AND d."ownerMembershipId" IS NOT NULL
      GROUP BY 1`;
  const closed = await db.$queryRaw<
    Owned<{ won: number; amount: string; lost: number }>[]
  >`
      SELECT
        d."ownerMembershipId"::text AS "ownerId",
        (count(*) FILTER (WHERE s."kind" = 'WON'))::int AS "won",
        coalesce(sum(d."amount") FILTER (WHERE s."kind" = 'WON'), 0)::text AS "amount",
        (count(*) FILTER (WHERE s."kind" = 'LOST'))::int AS "lost"
      ${dealsFrom(scope)}
        AND s."kind" IN ('WON', 'LOST')
        ${closedIn(scope, period)}
        AND d."ownerMembershipId" IS NOT NULL
      GROUP BY 1`;
  const leads = readsLeads
    ? await db.$queryRaw<Owned<{ created: number; qualified: number }>[]>`
          SELECT
            l."ownerMembershipId"::text AS "ownerId",
            count(*)::int AS "created",
            (count(*) FILTER (WHERE ${leadStep(context, 'qualified')}))::int AS "qualified"
          ${leadsFrom(scope, period)}
            AND l."ownerMembershipId" IS NOT NULL
          GROUP BY 1`
    : [];
  const tasks = readsTasks
    ? await db.$queryRaw<Owned<{ completed: number; overdue: number }>[]>`
          SELECT
            a."assigneeMembershipId"::text AS "ownerId",
            (count(*) FILTER (WHERE ${completedIn(scope, period)}))::int AS "completed",
            (count(*) FILTER (WHERE ${overdueOn(scope)}))::int AS "overdue"
          ${tasksFrom(scope)}
            AND a."assigneeMembershipId" IS NOT NULL
          GROUP BY 1`
    : [];
  const opens = byOwner(open);
  const results = byOwner(closed);
  const created = byOwner(leads);
  const work = byOwner(tasks);
  return {
    truncated: members.length > MAX_MEMBERS,
    members: members.slice(0, MAX_MEMBERS).map((member) => {
      const result = results.get(member.id);
      const won = result?.won ?? 0;
      const lost = result?.lost ?? 0;
      return {
        id: member.id,
        name: member.user.name,
        role: member.role.name,
        openCount: opens.get(member.id)?.count ?? 0,
        openAmount: decimal(opens.get(member.id)?.amount ?? null).toFixed(2),
        wonCount: won,
        wonAmount: decimal(result?.amount ?? null).toFixed(2),
        lostCount: lost,
        winRate: percent(won, won + lost),
        leads: readsLeads ? (created.get(member.id)?.created ?? 0) : null,
        qualifiedLeads: readsLeads
          ? (created.get(member.id)?.qualified ?? 0)
          : null,
        tasksCompleted: readsTasks
          ? (work.get(member.id)?.completed ?? 0)
          : null,
        overdueTasks: readsTasks ? (work.get(member.id)?.overdue ?? 0) : null,
      };
    }),
  };
}

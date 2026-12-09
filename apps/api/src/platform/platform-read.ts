import {
  AUDIT_ACTIONS,
  PLATFORM_ACTIONS,
  auditMetadataSchema,
  billingStatusSchema,
  type PlatformWorkspace,
} from '@crm/contracts';
import { activePlan } from '../billing/entitlements.js';
import type { Prisma } from '../generated/prisma/client.js';

export const workspaceInclude = {
  billing: true,
  _count: {
    select: { memberships: true, workflows: true, savedReports: true },
  },
} satisfies Prisma.OrganizationInclude;

export function presentWorkspace(
  row: Prisma.OrganizationGetPayload<{ include: typeof workspaceInclude }>,
  now: Date,
  canRefreshSubscription: boolean,
): PlatformWorkspace {
  const { plan, source } = activePlan(row.billing, now);
  const status = billingStatusSchema.safeParse(row.billing?.status ?? 'NONE');
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    createdAt: row.createdAt.toISOString(),
    suspendedAt: row.suspendedAt?.toISOString() ?? null,
    revision: row.operationsRevision,
    reportsPaused: row.reportsPaused,
    webhooksPaused: row.webhooksPaused,
    members: row._count.memberships,
    workflows: row._count.workflows,
    reports: row._count.savedReports,
    plan,
    source,
    billingStatus: status.success ? status.data : 'UNRECOGNIZED',
    trialEndsAt: row.billing?.trialEndsAt.toISOString() ?? null,
    currentPeriodEnd: row.billing?.currentPeriodEnd?.toISOString() ?? null,
    trialExtendedAt: row.billing?.trialExtendedAt?.toISOString() ?? null,
    canRefreshSubscription,
  };
}

const actions = Object.values(PLATFORM_ACTIONS);
export async function recentPlatformActivity(
  db: Prisma.TransactionClient,
  organizationId?: string,
) {
  const rows = await db.auditLog.findMany({
    where: {
      organizationId: organizationId ?? { not: null },
      action: { in: actions },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    take: 15,
    select: {
      id: true,
      organizationId: true,
      action: true,
      actorName: true,
      metadata: true,
      createdAt: true,
      organization: { select: { name: true } },
    },
  });
  return rows.flatMap((row) => {
    const action = actions.find((value) => value === row.action);
    if (!action || !row.organizationId || !row.organization) return [];
    const metadata = auditMetadataSchema.safeParse(row.metadata);
    return [
      {
        id: row.id,
        organizationId: row.organizationId,
        workspaceName: row.organization.name,
        label: AUDIT_ACTIONS[action].label,
        actor: row.actorName ?? 'Former operator',
        reason: metadata.success
          ? (metadata.data.platformReason ?? null)
          : null,
        createdAt: row.createdAt.toISOString(),
      },
    ];
  });
}

export async function queueCounts(
  db: Prisma.TransactionClient,
  organizationId?: string,
) {
  const scope = organizationId ? { organizationId } : {};
  return {
    workflows: {
      pending: await db.workflowRun.count({
        where: { ...scope, status: { in: ['QUEUED', 'AWAITING_APPROVAL'] } },
      }),
      attention: await db.workflowRun.count({
        where: { ...scope, status: 'FAILED' },
      }),
    },
    reports: {
      pending: await db.savedReport.count({
        where: { ...scope, nextRunAt: { not: null } },
      }),
      attention: await db.savedReport.count({
        where: { ...scope, schedule: { not: 'NONE' }, nextRunAt: null },
      }),
    },
    mail: {
      pending: await db.mailDelivery.count({
        where: {
          ...scope,
          sentAt: null,
          payload: { not: null },
          attempts: { lt: 5 },
        },
      }),
      attention: await db.mailDelivery.count({
        where: {
          ...scope,
          sentAt: null,
          failedAt: { not: null },
          attempts: { gte: 5 },
        },
      }),
    },
    webhooks: {
      pending: await db.webhookDelivery.count({
        where: { ...scope, status: 'QUEUED' },
      }),
      attention: await db.webhookDelivery.count({
        where: { ...scope, status: 'FAILED' },
      }),
    },
  };
}

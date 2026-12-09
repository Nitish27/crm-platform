import {
  TRIAL_DAYS,
  WORKSPACE_PLANS,
  type BillingStatusCode,
  type BillingView,
} from '@crm/contracts';
import { SafeProblem } from '../common/safe-problem.js';
import type { Prisma, WorkspaceBilling } from '../generated/prisma/client.js';

export const newTrialEnd = (now = new Date()) =>
  new Date(now.getTime() + TRIAL_DAYS * 86_400_000);
export function paidAccess(
  row: Pick<WorkspaceBilling, 'status' | 'cycle' | 'currentPeriodEnd'>,
  now: Date,
) {
  return (
    ['ACTIVE', 'TRIALING'].includes(row.status) &&
    row.cycle !== null &&
    row.currentPeriodEnd !== null &&
    row.currentPeriodEnd > now
  );
}
export function activePlan(row: WorkspaceBilling | null, now = new Date()) {
  const source: BillingView['source'] =
    row && paidAccess(row, now)
      ? 'SUBSCRIPTION'
      : row && row.trialEndsAt > now
        ? 'TRIAL'
        : 'FREE';
  const plan = source === 'FREE' ? 'FREE' : 'PRO';
  return { plan, source, limits: WORKSPACE_PLANS[plan] } as const;
}

async function limitsFor(db: Prisma.TransactionClient, organizationId: string) {
  const row = await db.workspaceBilling.findUnique({
    where: { organizationId },
  });
  return activePlan(row).limits;
}
export function pendingScope(now: Date) {
  return { acceptedAt: null, revokedAt: null, expiresAt: { gt: now } };
}
export function monthStart(now: Date) {
  return new Date(now.toISOString().slice(0, 7) + '-01T00:00:00.000Z');
}
export function planError(
  code: BillingStatusCode,
  status: number,
  detail: string,
) {
  return new SafeProblem<BillingStatusCode>(code, status, detail);
}
export async function reserveSeat(
  db: Prisma.TransactionClient,
  organizationId: string,
  includePending: boolean,
  excludingInvitation?: string,
) {
  const { seats } = await limitsFor(db, organizationId);
  const members = await db.organizationMembership.count({
    where: { organizationId },
  });
  const pending = includePending
    ? await db.invitation.count({
        where: {
          organizationId,
          ...pendingScope(new Date()),
          ...(excludingInvitation && { id: { not: excludingInvitation } }),
        },
      })
    : 0;
  if (members + pending >= seats)
    throw planError(
      'PLAN_LIMIT',
      409,
      `This plan allows ${seats} seats. Free a seat or ask an owner to upgrade the workspace.`,
    );
}
export async function reserveResource(
  db: Prisma.TransactionClient,
  organizationId: string,
  kind: 'reports' | 'workflows' | 'monthlyEmails',
) {
  const limit = (await limitsFor(db, organizationId))[kind];
  const where = { organizationId };
  switch (kind) {
    case 'reports':
      if ((await db.savedReport.count({ where })) < limit) return;
      break;
    case 'workflows':
      if ((await db.workflow.count({ where })) < limit) return;
      break;
    case 'monthlyEmails':
      if (
        (await db.auditLog.count({
          where: {
            organizationId,
            action: 'integration.email_queued',
            createdAt: { gte: monthStart(new Date()) },
          },
        })) < limit
      )
        return;
      break;
  }
  const names = {
    reports: 'saved reports',
    workflows: 'workflows',
    monthlyEmails: 'contact emails per UTC month',
  };
  throw planError(
    'PLAN_LIMIT',
    409,
    `This plan allows ${limit} ${names[kind]}. Ask a workspace owner about plan options.`,
  );
}
export async function hasPlanFeature(
  db: Prisma.TransactionClient,
  organizationId: string,
  feature: 'scheduledReports' | 'workflowWebhooks',
) {
  return (await limitsFor(db, organizationId))[feature];
}
export async function requirePlanFeature(
  db: Prisma.TransactionClient,
  organizationId: string,
  feature: 'scheduledReports' | 'workflowWebhooks',
) {
  if (!(await hasPlanFeature(db, organizationId, feature)))
    throw planError(
      'PLAN_REQUIRED',
      403,
      feature === 'scheduledReports'
        ? 'Scheduled reports require Pro.'
        : 'Workflow webhooks require Pro.',
    );
}

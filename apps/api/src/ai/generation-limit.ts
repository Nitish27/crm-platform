import type { AuditAction } from '@crm/contracts';
import { monthStart } from '../billing/entitlements.js';
import { SafeProblem } from '../common/safe-problem.js';
import type { Prisma } from '../generated/prisma/client.js';

const HOURLY_LIMIT = 20;
const MONTHLY_LIMIT = 200;

export async function requireGenerationBudget(
  db: Prisma.TransactionClient,
  organizationId: string,
  action: AuditAction,
  message: string,
) {
  const now = new Date();
  const where = { organizationId, action };
  const recent = await db.auditLog.count({
    where: {
      ...where,
      createdAt: { gte: new Date(now.getTime() - 3_600_000) },
    },
  });
  const monthly = await db.auditLog.count({
    where: { ...where, createdAt: { gte: monthStart(now) } },
  });
  if (recent >= HOURLY_LIMIT || monthly >= MONTHLY_LIMIT)
    throw new SafeProblem('RATE_LIMITED', 429, message);
}

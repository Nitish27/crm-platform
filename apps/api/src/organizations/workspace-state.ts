import { SafeProblem } from '../common/safe-problem.js';
import type { Prisma } from '../generated/prisma/client.js';

export const openWorkspace = { suspendedAt: null } as const;
export const reportsWorkspace = {
  ...openWorkspace,
  reportsPaused: false,
} as const;
export const webhooksWorkspace = {
  ...openWorkspace,
  webhooksPaused: false,
} as const;

export function requireOpenWorkspace(suspendedAt: Date | null) {
  if (suspendedAt)
    throw new SafeProblem(
      'WORKSPACE_SUSPENDED',
      423,
      'This workspace is suspended. Contact your workspace administrator.',
    );
}

export async function workspaceCanRun(
  db: Pick<Prisma.TransactionClient, 'organization'>,
  id: string,
  policy: Prisma.OrganizationWhereInput,
) {
  return Boolean(
    await db.organization.findFirst({
      where: { id, ...policy },
      select: { id: true },
    }),
  );
}

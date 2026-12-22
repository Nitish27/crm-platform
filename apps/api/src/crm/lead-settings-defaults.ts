import {
  DEFAULT_DISQUALIFY_REASONS,
  DEFAULT_LEAD_SOURCES,
} from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';

/** Gives a new workspace the default lead sources and disqualify reasons. */
export async function createDefaultLeadSettings(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<void> {
  await tx.leadSource.createMany({
    data: DEFAULT_LEAD_SOURCES.map((name, position) => ({
      organizationId,
      name,
      position,
    })),
  });
  await tx.leadDisqualifyReason.createMany({
    data: DEFAULT_DISQUALIFY_REASONS.map((reason, position) => ({
      organizationId,
      name: reason.name,
      suggestReopenDays: reason.suggestReopenDays,
      position,
    })),
  });
}

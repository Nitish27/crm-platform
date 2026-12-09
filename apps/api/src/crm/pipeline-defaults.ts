import { STARTER_PIPELINE } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';

export function createStarterPipeline(
  tx: Prisma.TransactionClient,
  organizationId: string,
) {
  return tx.salesPipeline.create({
    data: {
      organizationId,
      name: STARTER_PIPELINE.name,
      stages: {
        create: STARTER_PIPELINE.stages.map((stage, position) => ({
          ...stage,
          position,
        })),
      },
    },
  });
}

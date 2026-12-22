import type { Prisma } from '../generated/prisma/client.js';

/**
 * Spells a typed source the way the workspace list does, ignoring letter case
 * and outer spaces. Values not on the list are kept as typed, so imports never
 * fail on a new source.
 */
export async function normalizeLeadSource(
  tx: Prisma.TransactionClient,
  organizationId: string,
  source: string,
): Promise<string> {
  const trimmed = source.trim();
  if (!trimmed) return '';
  const entry = await tx.leadSource.findFirst({
    where: { organizationId, name: { equals: trimmed, mode: 'insensitive' } },
    select: { name: true },
  });
  return entry?.name ?? trimmed;
}

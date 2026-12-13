import type { DealView } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { scopedOrganization } from '../authorization/authorization.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { ownersFor } from './record-owners.js';
import { stageView } from './pipelines.service.js';

export const dealLocation = {
  stage: { include: { pipeline: { select: { id: true, name: true } } } },
} satisfies Prisma.DealInclude;
type DealRow = Prisma.DealGetPayload<{ include: typeof dealLocation }>;

export async function presentDeals(
  db: Prisma.TransactionClient,
  context: TenantContext,
  rows: DealRow[],
): Promise<DealView[]> {
  const contactIds = rows.flatMap((row) =>
    row.contactId ? [row.contactId] : [],
  );
  const companyIds = rows.flatMap((row) =>
    row.companyId ? [row.companyId] : [],
  );
  const { organizationId } = context;

  const [owner, contacts, companies] = await Promise.all([
    ownersFor(db, context, rows),
    contactIds.length
      ? db.contact.findMany({
          where: {
            organizationId,
            id: { in: contactIds },
            organization: scopedOrganization(context, 'contacts.read'),
          },
          select: { id: true, firstName: true, lastName: true },
        })
      : [],
    companyIds.length
      ? db.company.findMany({
          where: {
            organizationId,
            id: { in: companyIds },
            organization: scopedOrganization(context, 'companies.read'),
          },
          select: { id: true, name: true },
        })
      : [],
  ]);
  const contactById = new Map(
    contacts.map(({ id, firstName, lastName }) => [
      id,
      { id, name: [firstName, lastName].filter(Boolean).join(' ') },
    ]),
  );
  const companyById = new Map(
    companies.map((company) => [company.id, company]),
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    amount: row.amount?.toFixed(2) ?? null,
    currency: row.currency as DealView['currency'],
    expectedCloseDate:
      row.expectedCloseDate?.toISOString().slice(0, 10) ?? null,
    closedAt: row.closedAt?.toISOString() ?? null,
    pipeline: row.stage.pipeline,
    stage: stageView(row.stage),
    contact: contactById.get(row.contactId ?? '') ?? null,
    company: companyById.get(row.companyId ?? '') ?? null,
    owner: owner(row),
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function dealResult(
  db: Prisma.TransactionClient,
  context: TenantContext,
  row: DealRow,
) {
  const [deal] = await presentDeals(db, context, [row]);
  return { deal: deal! };
}

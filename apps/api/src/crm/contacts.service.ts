import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ContactInput, ContactUpdate } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { auditRecord, presentContact, requireRevision } from './crm-records.js';
import { readableCompanies } from './contacts.repository.js';
import { ownerFor } from './record-owners.js';

async function companySummary(
  tx: Prisma.TransactionClient,
  scope: CollaborationScope,
  id: string | null,
) {
  return id
    ? tx.company.findFirst({
        where: { ...readableCompanies(scope.tenant), id },
        select: { id: true, name: true },
      })
    : null;
}

@Injectable()
export class ContactsService {
  constructor(
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  create(scope: CollaborationScope, input: ContactInput) {
    return this.transactions.run(scope, 'contacts.create', async (tx) => {
      const company = await companySummary(tx, scope, input.companyId);
      if (input.companyId && !company) throw new NotFoundException();
      const row = await tx.contact.create({
        data: {
          ...input,
          organizationId: scope.tenant.organizationId,
          ownerMembershipId: scope.tenant.membershipId,
        },
      });
      await auditRecord(tx, scope, 'contact.created', row.id);
      return {
        contact: presentContact(
          row,
          company,
          await ownerFor(tx, scope.tenant, row),
        ),
      };
    });
  }
  update(scope: CollaborationScope, id: string, input: ContactUpdate) {
    return this.transactions.run(scope, 'contacts.update', async (tx) => {
      const organizationId = scope.tenant.organizationId;
      const key = { organizationId_id: { organizationId, id } };
      const current = await tx.contact.findUnique({ where: key });
      if (!current) throw new NotFoundException();
      const { revision, companyId } = input;
      requireRevision(current, revision);
      const data = {
        firstName: input.firstName ?? current.firstName,
        lastName: input.lastName ?? current.lastName,
        email: input.email ?? current.email,
        phone: input.phone ?? current.phone,
        title: input.title ?? current.title,
        companyId: companyId === undefined ? current.companyId : companyId,
      };
      const company = await companySummary(tx, scope, data.companyId);
      if (companyId && !company) throw new NotFoundException();
      const changed = (Object.keys(data) as (keyof typeof data)[]).some(
        (field) => current[field] !== data[field],
      );
      const row = changed
        ? await tx.contact.update({
            where: key,
            data: { ...data, revision: { increment: 1 } },
          })
        : current;
      if (changed) await auditRecord(tx, scope, 'contact.updated', id);
      return {
        contact: presentContact(
          row,
          company,
          await ownerFor(tx, scope.tenant, row),
        ),
      };
    });
  }
  remove(scope: CollaborationScope, id: string, revision: number) {
    return this.transactions.run(scope, 'contacts.delete', async (tx) => {
      const key = {
        organizationId_id: { organizationId: scope.tenant.organizationId, id },
      };
      const current = await tx.contact.findUnique({ where: key });
      if (!current) throw new NotFoundException();
      requireRevision(current, revision);
      await tx.lead.updateMany({
        where: {
          organizationId: scope.tenant.organizationId,
          convertedContactId: id,
        },
        data: { convertedContactId: null, revision: { increment: 1 } },
      });
      await tx.deal.updateMany({
        where: { organizationId: scope.tenant.organizationId, contactId: id },
        data: { contactId: null, revision: { increment: 1 } },
      });
      await tx.contact.delete({ where: key });
      await auditRecord(tx, scope, 'contact.deleted', id);
      return { ok: true as const };
    });
  }
}

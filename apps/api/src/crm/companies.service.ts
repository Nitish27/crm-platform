import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CompanyInput, CompanyUpdate, CrmErrorCode } from '@crm/contracts';
import { Prisma } from '../generated/prisma/client.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import {
  roleAuthority,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import { SafeProblem } from '../common/safe-problem.js';
import { auditRecord, presentCompany, requireRevision } from './crm-records.js';
import { ownerFor } from './record-owners.js';

const linkedCompany = () =>
  new SafeProblem<CrmErrorCode>(
    'COMPANY_HAS_CONTACTS',
    409,
    'Unlink or move the contacts associated with this company before deleting it.',
  );

@Injectable()
export class CompaniesService {
  constructor(
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  create(scope: CollaborationScope, input: CompanyInput) {
    return this.transactions.run(
      scope,
      'companies.create',
      async (tx, actor) => {
        const row = await tx.company.create({
          data: {
            ...input,
            organizationId: scope.tenant.organizationId,
            ownerMembershipId: scope.tenant.membershipId,
          },
        });
        await auditRecord(tx, scope, 'company.created', row.id);
        const canCount = roleAuthority(actor.role).permissions.includes(
          'contacts.read',
        );
        return {
          company: presentCompany(
            row,
            canCount ? 0 : null,
            await ownerFor(tx, scope.tenant, row),
          ),
        };
      },
    );
  }
  update(scope: CollaborationScope, id: string, input: CompanyUpdate) {
    return this.transactions.run(
      scope,
      'companies.update',
      async (tx, actor) => {
        const organizationId = scope.tenant.organizationId;
        const key = { organizationId_id: { organizationId, id } };
        const current = await tx.company.findUnique({ where: key });
        if (!current) throw new NotFoundException();
        requireRevision(current, input.revision);
        const data = {
          name: input.name ?? current.name,
          industry: input.industry ?? current.industry,
          website: input.website ?? current.website,
        };
        const changed =
          current.name !== data.name ||
          current.industry !== data.industry ||
          current.website !== data.website;
        const row = changed
          ? await tx.company.update({
              where: key,
              data: { ...data, revision: { increment: 1 } },
            })
          : current;
        if (changed) await auditRecord(tx, scope, 'company.updated', id);
        const count = roleAuthority(actor.role).permissions.includes(
          'contacts.read',
        )
          ? await tx.contact.count({
              where: {
                organizationId,
                companyId: id,
                organization: scopedOrganization(scope.tenant, 'contacts.read'),
              },
            })
          : null;
        return {
          company: presentCompany(
            row,
            count,
            await ownerFor(tx, scope.tenant, row),
          ),
        };
      },
    );
  }
  async remove(scope: CollaborationScope, id: string, revision: number) {
    try {
      return await this.transactions.run(
        scope,
        'companies.delete',
        async (tx) => {
          const organizationId = scope.tenant.organizationId;
          const key = { organizationId_id: { organizationId, id } };
          const current = await tx.company.findUnique({ where: key });
          if (!current) throw new NotFoundException();
          requireRevision(current, revision);
          if (
            await tx.contact.findFirst({
              where: { organizationId, companyId: id },
              select: { id: true },
            })
          )
            throw linkedCompany();
          await tx.lead.updateMany({
            where: { organizationId, convertedCompanyId: id },
            data: { convertedCompanyId: null, revision: { increment: 1 } },
          });
          await tx.deal.updateMany({
            where: {
              organizationId: scope.tenant.organizationId,
              companyId: id,
            },
            data: { companyId: null, revision: { increment: 1 } },
          });
          await tx.company.delete({ where: key });
          await auditRecord(tx, scope, 'company.deleted', id);
          return { ok: true as const };
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      )
        throw linkedCompany();
      throw error;
    }
  }
}

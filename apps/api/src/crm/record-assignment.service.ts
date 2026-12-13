import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CrmAssignment } from '@crm/contracts';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { auditRecord, requireRevision } from './crm-records.js';
import { requireOpenLead } from './lead-lifecycle.js';

@Injectable()
export class RecordAssignmentService {
  constructor(
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  assign(
    scope: CollaborationScope,
    kind: 'lead' | 'contact' | 'company' | 'deal',
    id: string,
    input: CrmAssignment,
  ) {
    const permission = {
      lead: 'leads.update',
      contact: 'contacts.update',
      company: 'companies.update',
      deal: 'deals.update',
    } as const;
    return this.transactions.run(scope, permission[kind], async (tx) => {
      await this.authorization.require(scope.tenant, 'crm.assign', tx);
      const { organizationId } = scope.tenant;
      const where = { organizationId_id: { organizationId, id } };
      const current =
        kind === 'lead'
          ? await tx.lead.findUnique({ where })
          : kind === 'contact'
            ? await tx.contact.findUnique({ where })
            : kind === 'company'
              ? await tx.company.findUnique({ where })
              : await tx.deal.findUnique({ where });
      if (!current) throw new NotFoundException();
      requireRevision(current, input.revision);
      if ('status' in current) requireOpenLead(current.status);

      const { ownerMembershipId } = input;
      if (ownerMembershipId === current.ownerMembershipId)
        return { ok: true as const };
      if (
        ownerMembershipId &&
        !(await tx.organizationMembership.findUnique({
          where: {
            organizationId_id: { organizationId, id: ownerMembershipId },
          },
          select: { id: true },
        }))
      )
        throw new NotFoundException();

      const data = { ownerMembershipId, revision: { increment: 1 } };
      switch (kind) {
        case 'deal':
          await tx.deal.update({ where, data });
          break;
        case 'lead':
          await tx.lead.update({ where, data });
          break;
        case 'contact':
          await tx.contact.update({ where, data });
          break;
        case 'company':
          await tx.company.update({ where, data });
          break;
      }
      await auditRecord(tx, scope, `${kind}.assigned`, id);
      return { ok: true as const };
    });
  }
}

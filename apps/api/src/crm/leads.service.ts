import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CrmErrorCode,
  LeadConvert,
  LeadInput,
  LeadUpdate,
} from '@crm/contracts';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { auditRecord, requireRevision } from './crm-records.js';
import { requireOpenLead } from './lead-lifecycle.js';
import { leadResult } from './leads.presenter.js';
import { enqueueWorkflows } from '../workflows/workflow-events.js';

@Injectable()
export class LeadsService {
  constructor(
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  create(scope: CollaborationScope, input: LeadInput) {
    return this.transactions.run(scope, 'leads.create', async (tx) => {
      const { organizationId, membershipId } = scope.tenant;
      const row = await tx.lead.create({
        data: { ...input, organizationId, ownerMembershipId: membershipId },
      });
      await auditRecord(tx, scope, 'lead.created', row.id);
      await enqueueWorkflows(tx, organizationId, row, {
        kind: 'LEAD_CREATED',
        status: input.status,
      });
      return leadResult(tx, scope.tenant, row);
    });
  }

  update(scope: CollaborationScope, id: string, input: LeadUpdate) {
    return this.transactions.run(scope, 'leads.update', async (tx) => {
      const where = {
        organizationId_id: { organizationId: scope.tenant.organizationId, id },
      };
      const current = await tx.lead.findUnique({ where });
      if (!current) throw new NotFoundException();
      requireRevision(current, input.revision);
      requireOpenLead(current.status);
      const changes = {
        firstName: input.firstName ?? current.firstName,
        lastName: input.lastName ?? current.lastName,
        email: input.email ?? current.email,
        phone: input.phone ?? current.phone,
        title: input.title ?? current.title,
        companyName: input.companyName ?? current.companyName,
        source: input.source ?? current.source,
        status: input.status ?? current.status,
      };
      const changed = (Object.keys(changes) as (keyof typeof changes)[]).some(
        (field) => changes[field] !== current[field],
      );
      if (!changed) return leadResult(tx, scope.tenant, current);
      const row = await tx.lead.update({
        where,
        data: { ...changes, revision: { increment: 1 } },
      });
      await auditRecord(tx, scope, 'lead.updated', id);
      if (input.status && input.status !== current.status)
        await enqueueWorkflows(tx, scope.tenant.organizationId, row, {
          kind: 'LEAD_STATUS_CHANGED',
          status: input.status,
        });
      return leadResult(tx, scope.tenant, row);
    });
  }

  remove(scope: CollaborationScope, id: string, revision: number) {
    return this.transactions.run(scope, 'leads.delete', async (tx) => {
      const where = {
        organizationId_id: { organizationId: scope.tenant.organizationId, id },
      };
      const current = await tx.lead.findUnique({ where });
      if (!current) throw new NotFoundException();
      requireRevision(current, revision);
      requireOpenLead(current.status);
      await tx.lead.delete({ where });
      await auditRecord(tx, scope, 'lead.deleted', id);
      return { ok: true as const };
    });
  }

  convert(scope: CollaborationScope, id: string, input: LeadConvert) {
    return this.transactions.run(scope, 'leads.convert', async (tx) => {
      const { organizationId } = scope.tenant;
      const where = { organizationId_id: { organizationId, id } };
      const current = await tx.lead.findUnique({ where });
      if (!current) throw new NotFoundException();
      requireRevision(current, input.revision);
      requireOpenLead(current.status);
      if (current.status !== 'QUALIFIED')
        throw new SafeProblem<CrmErrorCode>(
          'LEAD_NOT_QUALIFIED',
          409,
          'Set the lead status to Qualified before converting it.',
        );
      await this.authorization.require(scope.tenant, 'contacts.create', tx);
      const { ownerMembershipId, firstName, lastName, email, phone, title } =
        current;
      let companyId: string | null = null;
      if (input.company.mode === 'existing') {
        await this.authorization.require(scope.tenant, 'companies.read', tx);
        const company = await tx.company.findUnique({
          where: {
            organizationId_id: { organizationId, id: input.company.companyId },
          },
          select: { id: true },
        });
        if (!company) throw new NotFoundException();
        companyId = company.id;
      } else if (input.company.mode === 'new') {
        await this.authorization.require(scope.tenant, 'companies.create', tx);
        if (!current.companyName)
          throw new SafeProblem<CrmErrorCode>(
            'LEAD_COMPANY_REQUIRED',
            409,
            'Add a company name to the lead before creating a company.',
          );
        const company = await tx.company.create({
          data: {
            organizationId,
            ownerMembershipId,
            name: current.companyName,
          },
        });
        companyId = company.id;
        await auditRecord(tx, scope, 'company.created', company.id);
      }
      const contact = await tx.contact.create({
        data: {
          organizationId,
          ownerMembershipId,
          companyId,
          firstName,
          lastName,
          email,
          phone,
          title,
        },
      });
      await auditRecord(tx, scope, 'contact.created', contact.id);
      const row = await tx.lead.update({
        where,
        data: {
          status: 'CONVERTED',
          convertedAt: new Date(),
          convertedContactId: contact.id,
          convertedCompanyId: companyId,
          revision: { increment: 1 },
        },
      });
      await auditRecord(tx, scope, 'lead.converted', id);
      return leadResult(tx, scope.tenant, row);
    });
  }
}

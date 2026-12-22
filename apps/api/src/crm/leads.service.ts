import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CrmErrorCode,
  LeadConvert,
  LeadInput,
  LeadStatusBatch,
  LeadStatusBatchResult,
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
import { normalizeLeadSource } from './lead-sources.js';
import {
  disqualificationColumns,
  leadActor,
  leadDisqualification,
  moveLeadStatus,
  recordLeadCreated,
} from './lead-transitions.js';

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
      const source = await normalizeLeadSource(
        tx,
        organizationId,
        input.source,
      );
      const row = await tx.lead.create({
        data: {
          ...input,
          source,
          organizationId,
          ownerMembershipId: membershipId,
        },
      });
      await recordLeadCreated(
        tx,
        organizationId,
        row,
        await leadActor(tx, scope),
      );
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
      const { organizationId } = scope.tenant;
      const where = { organizationId_id: { organizationId, id } };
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
        source:
          input.source === undefined
            ? current.source
            : await normalizeLeadSource(tx, organizationId, input.source),
      };
      const edited = (Object.keys(changes) as (keyof typeof changes)[]).some(
        (field) => changes[field] !== current[field],
      );
      const status = input.status ?? current.status;
      const disqualification =
        input.disqualification && leadDisqualification(input.disqualification);
      // Disqualifying a disqualified lead again changes its reason or date.
      const requalified = status === current.status && disqualification;
      if (!edited && status === current.status && !requalified)
        return leadResult(tx, scope.tenant, current);
      const row =
        status !== current.status
          ? await moveLeadStatus(tx, {
              organizationId,
              lead: current,
              to: status,
              cause: 'MEMBER',
              actor: await leadActor(tx, scope),
              disqualification,
              changes,
            })
          : await tx.lead.update({
              where,
              data: {
                ...changes,
                ...(requalified
                  ? await disqualificationColumns(
                      tx,
                      organizationId,
                      requalified,
                    )
                  : {}),
                revision: { increment: 1 },
              },
            });
      if (edited || requalified)
        await auditRecord(tx, scope, 'lead.updated', id);
      return leadResult(tx, scope.tenant, row);
    });
  }

  /** Moves every listed lead, or none when any changed or is unavailable. */
  changeStatuses(
    scope: CollaborationScope,
    input: LeadStatusBatch,
  ): Promise<LeadStatusBatchResult> {
    return this.transactions.run(scope, 'leads.update', async (tx) => {
      const { organizationId } = scope.tenant;
      const rows = await tx.lead.findMany({
        where: {
          organizationId,
          id: { in: input.leads.map((lead) => lead.id) },
        },
      });
      if (rows.length !== input.leads.length) throw new NotFoundException();
      const byId = new Map(rows.map((row) => [row.id, row]));
      for (const entry of input.leads) {
        const row = byId.get(entry.id)!;
        requireOpenLead(row.status);
        requireRevision(row, entry.revision);
      }
      const actor = await leadActor(tx, scope);
      const disqualification =
        input.disqualification && leadDisqualification(input.disqualification);
      let updated = 0;
      for (const entry of input.leads) {
        const lead = byId.get(entry.id)!;
        if (lead.status === input.status) continue;
        await moveLeadStatus(tx, {
          organizationId,
          lead,
          to: input.status,
          cause: 'MEMBER',
          actor,
          disqualification,
        });
        updated += 1;
      }
      return { updated };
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
      const row = await moveLeadStatus(tx, {
        organizationId,
        lead: current,
        to: 'CONVERTED',
        cause: 'CONVERSION',
        actor: await leadActor(tx, scope),
        changes: {
          convertedAt: new Date(),
          convertedContactId: contact.id,
          convertedCompanyId: companyId,
        },
      });
      await auditRecord(tx, scope, 'lead.converted', id);
      return leadResult(tx, scope.tenant, row);
    });
  }
}

import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { DealInput, DealMove, DealUpdate } from '@crm/contracts';
import { Prisma } from '../generated/prisma/client.js';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { auditRecord, requireRevision } from './crm-records.js';
import { dealLocation, dealResult } from './deals.presenter.js';
import { enqueueWorkflows } from '../workflows/workflow-events.js';

const date = (value: string | null) =>
  value ? new Date(value + 'T00:00:00.000Z') : null;

@Injectable()
export class DealsService {
  constructor(
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  private async checkLinks(
    tx: Prisma.TransactionClient,
    scope: CollaborationScope,
    companyId?: string | null,
    contactId?: string | null,
  ) {
    const { organizationId } = scope.tenant;
    if (companyId) {
      await this.authorization.require(scope.tenant, 'companies.read', tx);
      if (
        !(await tx.company.findUnique({
          where: { organizationId_id: { organizationId, id: companyId } },
          select: { id: true },
        }))
      )
        throw new NotFoundException();
    }
    if (contactId) {
      await this.authorization.require(scope.tenant, 'contacts.read', tx);
      if (
        !(await tx.contact.findUnique({
          where: { organizationId_id: { organizationId, id: contactId } },
          select: { id: true },
        }))
      )
        throw new NotFoundException();
    }
  }

  private async checkStage(
    tx: Prisma.TransactionClient,
    scope: CollaborationScope,
    pipelineId: string,
    stageId: string,
  ) {
    await this.authorization.require(scope.tenant, 'pipelines.read', tx);
    const stage = await tx.salesStage.findUnique({
      where: {
        organizationId_pipelineId_id: {
          organizationId: scope.tenant.organizationId,
          pipelineId,
          id: stageId,
        },
      },
      select: { kind: true },
    });
    if (!stage) throw new NotFoundException();
    return stage;
  }

  create(scope: CollaborationScope, input: DealInput) {
    return this.transactions.run(scope, 'deals.create', async (tx) => {
      const stage = await this.checkStage(
        tx,
        scope,
        input.pipelineId,
        input.stageId,
      );
      await this.checkLinks(tx, scope, input.companyId, input.contactId);
      const { organizationId, membershipId } = scope.tenant;
      const row = await tx.deal.create({
        data: {
          ...input,
          expectedCloseDate: date(input.expectedCloseDate),
          closedAt: stage.kind === 'OPEN' ? null : new Date(),
          organizationId,
          ownerMembershipId: membershipId,
        },
        include: dealLocation,
      });
      await auditRecord(tx, scope, 'deal.created', row.id);
      return dealResult(tx, scope.tenant, row);
    });
  }

  update(scope: CollaborationScope, id: string, input: DealUpdate) {
    return this.transactions.run(scope, 'deals.update', async (tx) => {
      await this.authorization.require(scope.tenant, 'pipelines.read', tx);
      const where = {
        organizationId_id: { organizationId: scope.tenant.organizationId, id },
      };
      const current = await tx.deal.findUnique({
        where,
        include: dealLocation,
      });
      if (!current) throw new NotFoundException();
      requireRevision(current, input.revision);
      await this.checkLinks(tx, scope, input.companyId, input.contactId);
      const data = {
        name: input.name ?? current.name,
        amount:
          input.amount === undefined
            ? current.amount
            : input.amount === null
              ? null
              : new Prisma.Decimal(input.amount),
        currency: input.currency ?? current.currency,
        expectedCloseDate:
          input.expectedCloseDate === undefined
            ? current.expectedCloseDate
            : date(input.expectedCloseDate),
        companyId:
          input.companyId === undefined ? current.companyId : input.companyId,
        contactId:
          input.contactId === undefined ? current.contactId : input.contactId,
      };
      if (
        data.name === current.name &&
        String(data.amount) === String(current.amount) &&
        data.currency === current.currency &&
        data.expectedCloseDate?.getTime() ===
          current.expectedCloseDate?.getTime() &&
        data.companyId === current.companyId &&
        data.contactId === current.contactId
      )
        return dealResult(tx, scope.tenant, current);
      const row = await tx.deal.update({
        where,
        data: { ...data, revision: { increment: 1 } },
        include: dealLocation,
      });
      await auditRecord(tx, scope, 'deal.updated', id);
      return dealResult(tx, scope.tenant, row);
    });
  }

  move(scope: CollaborationScope, id: string, input: DealMove) {
    return this.transactions.run(scope, 'deals.update', async (tx) => {
      const { pipelineId, stageId } = input;
      const stage = await this.checkStage(tx, scope, pipelineId, stageId);
      const where = {
        organizationId_id: { organizationId: scope.tenant.organizationId, id },
      };
      const current = await tx.deal.findUnique({
        where,
        include: dealLocation,
      });
      if (!current) throw new NotFoundException();
      requireRevision(current, input.revision);
      if (current.pipelineId === pipelineId && current.stageId === stageId)
        return dealResult(tx, scope.tenant, current);
      const row = await tx.deal.update({
        where,
        data: {
          pipelineId,
          stageId,
          closedAt:
            stage.kind === current.stage.kind
              ? current.closedAt
              : stage.kind === 'OPEN'
                ? null
                : new Date(),
          revision: { increment: 1 },
        },
        include: dealLocation,
      });
      await auditRecord(tx, scope, 'deal.moved', id);
      await enqueueWorkflows(tx, scope.tenant.organizationId, row, {
        kind: 'DEAL_MOVED',
        stageKind: stage.kind,
      });
      return dealResult(tx, scope.tenant, row);
    });
  }

  remove(scope: CollaborationScope, id: string, revision: number) {
    return this.transactions.run(scope, 'deals.delete', async (tx) => {
      const where = {
        organizationId_id: { organizationId: scope.tenant.organizationId, id },
      };
      const current = await tx.deal.findUnique({ where });
      if (!current) throw new NotFoundException();
      requireRevision(current, revision);
      await tx.deal.delete({ where });
      await auditRecord(tx, scope, 'deal.deleted', id);
      return { ok: true as const };
    });
  }
}

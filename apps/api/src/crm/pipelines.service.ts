import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  MAX_PIPELINES,
  type CrmErrorCode,
  type PipelineInput,
  type PipelineUpdate,
} from '@crm/contracts';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import type {
  Prisma,
  SalesPipeline,
  SalesStage,
} from '../generated/prisma/client.js';
import { SafeProblem } from '../common/safe-problem.js';
import { auditRecord, requireRevision } from './crm-records.js';

const stagesOrder = {
  stages: { orderBy: { position: 'asc' } },
} satisfies Prisma.SalesPipelineInclude;

export const stageView = ({
  id,
  name,
  kind,
  probability,
  position,
}: SalesStage) => ({ id, name, kind, probability, position });
const present = (row: SalesPipeline & { stages: SalesStage[] }) => ({
  id: row.id,
  name: row.name,
  revision: row.revision,
  stages: row.stages.map(stageView),
});

@Injectable()
export class PipelinesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  async list(context: TenantContext) {
    await this.authorization.require(context, 'pipelines.read');
    const rows = await this.database.client.salesPipeline.findMany({
      where: {
        organizationId: context.organizationId,
        organization: scopedOrganization(context, 'pipelines.read'),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_PIPELINES,
      include: stagesOrder,
    });
    return { pipelines: rows.map(present) };
  }

  private async nameAvailable(
    tx: Prisma.TransactionClient,
    organizationId: string,
    name: string,
    id?: string,
  ) {
    const existing = await tx.salesPipeline.findFirst({
      where: {
        organizationId,
        name: { equals: name, mode: 'insensitive' },
        ...(id ? { id: { not: id } } : {}),
      },
      select: { id: true },
    });
    if (existing)
      throw new SafeProblem<CrmErrorCode>(
        'PIPELINE_NAME_UNAVAILABLE',
        409,
        'A pipeline already uses that name.',
      );
  }

  create(scope: CollaborationScope, input: PipelineInput) {
    return this.transactions.run(scope, 'pipelines.manage', async (tx) => {
      await this.authorization.require(scope.tenant, 'pipelines.read', tx);
      const { organizationId } = scope.tenant;
      if (
        (await tx.salesPipeline.count({ where: { organizationId } })) >=
        MAX_PIPELINES
      )
        throw new SafeProblem<CrmErrorCode>(
          'PIPELINE_LIMIT',
          409,
          'This workspace has reached its pipeline limit.',
        );
      await this.nameAvailable(tx, organizationId, input.name);
      const row = await tx.salesPipeline.create({
        data: {
          organizationId,
          name: input.name,
          stages: {
            create: input.stages.map((stage, position) => ({
              ...stage,
              position,
            })),
          },
        },
        include: stagesOrder,
      });
      await auditRecord(tx, scope, 'pipeline.created', row.id);
      return { pipeline: present(row) };
    });
  }

  update(scope: CollaborationScope, id: string, input: PipelineUpdate) {
    return this.transactions.run(scope, 'pipelines.manage', async (tx) => {
      await this.authorization.require(scope.tenant, 'pipelines.read', tx);
      const { organizationId } = scope.tenant;
      const where = { organizationId_id: { organizationId, id } };
      const current = await tx.salesPipeline.findUnique({
        where,
        include: stagesOrder,
      });
      if (!current) throw new NotFoundException();
      requireRevision(current, input.revision);
      const previous = new Map(
        current.stages.map((stage) => [stage.id, stage]),
      );
      const next = new Map(input.stages.map((stage) => [stage.id, stage]));
      if (input.stages.some((stage) => stage.id && !previous.has(stage.id)))
        throw new NotFoundException();

      const changed =
        input.name !== current.name ||
        input.stages.length !== current.stages.length ||
        input.stages.some((stage, position) => {
          const old = current.stages[position];
          return (
            !old ||
            old.id !== stage.id ||
            old.name !== stage.name ||
            old.kind !== stage.kind ||
            old.probability !== stage.probability
          );
        });
      if (!changed) return { pipeline: present(current) };

      const restricted = current.stages
        .filter((stage) => next.get(stage.id)?.kind !== stage.kind)
        .map((stage) => stage.id);
      if (
        restricted.length &&
        (await tx.deal.findFirst({
          where: {
            organizationId,
            pipelineId: id,
            stageId: { in: restricted },
          },
          select: { id: true },
        }))
      )
        throw new SafeProblem<CrmErrorCode>(
          'STAGE_HAS_DEALS',
          409,
          'Move all deals out of a stage before removing it or changing its outcome.',
        );

      await this.nameAvailable(tx, organizationId, input.name, id);
      const removed = current.stages
        .filter((stage) => !next.has(stage.id))
        .map((stage) => stage.id);
      if (removed.length)
        await tx.salesStage.deleteMany({
          where: { organizationId, pipelineId: id, id: { in: removed } },
        });
      for (const [
        position,
        { id: stageId, ...stage },
      ] of input.stages.entries()) {
        if (stageId) {
          await tx.salesStage.update({
            where: {
              organizationId_pipelineId_id: {
                organizationId,
                pipelineId: id,
                id: stageId,
              },
            },
            data: { ...stage, position },
          });
        } else {
          await tx.salesStage.create({
            data: { organizationId, pipelineId: id, ...stage, position },
          });
        }
      }
      const row = await tx.salesPipeline.update({
        where,
        data: { name: input.name, revision: { increment: 1 } },
        include: stagesOrder,
      });
      await auditRecord(tx, scope, 'pipeline.updated', id);
      return { pipeline: present(row) };
    });
  }

  remove(scope: CollaborationScope, id: string, revision: number) {
    return this.transactions.run(scope, 'pipelines.manage', async (tx) => {
      await this.authorization.require(scope.tenant, 'pipelines.read', tx);
      const { organizationId } = scope.tenant;
      const where = { organizationId_id: { organizationId, id } };
      const current = await tx.salesPipeline.findUnique({ where });
      if (!current) throw new NotFoundException();
      requireRevision(current, revision);
      if (
        await tx.deal.findFirst({
          where: { organizationId, pipelineId: id },
          select: { id: true },
        })
      )
        throw new SafeProblem<CrmErrorCode>(
          'PIPELINE_HAS_DEALS',
          409,
          'Move or delete all deals before deleting this pipeline.',
        );
      await tx.salesPipeline.delete({ where });
      await auditRecord(tx, scope, 'pipeline.deleted', id);
      return { ok: true as const };
    });
  }
}

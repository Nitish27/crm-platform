import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  MAX_FILES_PER_RECORD,
  type CrmErrorCode,
  type DirectoryBulk,
  type DirectoryKind,
  type DirectoryMerge,
} from '@crm/contracts';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { auditRecord, requireRevision } from '../crm/crm-records.js';
import { requireOpenLead } from '../crm/lead-lifecycle.js';
import { authorFields } from '../activities/activity-presenter.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { requireDirectoryKind } from './directory-policy.js';
import {
  DIRECTORY_RESOURCES,
  findDirectoryRows,
  PARENT_IDS,
  presentDirectoryRows,
  readDirectoryValues,
  readableDirectory,
  requireDirectoryRow,
  writeDirectoryRow,
} from './directory-records.js';

type Row = Awaited<ReturnType<typeof requireDirectoryRow>>;
function match(row: Row) {
  if ('email' in row)
    return row.email && (!('status' in row) || row.status !== 'CONVERTED')
      ? {
          email: { equals: row.email, mode: 'insensitive' as const },
          ...('status' in row ? { status: { not: 'CONVERTED' as const } } : {}),
        }
      : null;
  return {
    name: { equals: row.name, mode: 'insensitive' as const },
    ...('pipelineId' in row
      ? { pipelineId: row.pipelineId, companyId: row.companyId }
      : {}),
  };
}
async function duplicateRows(
  db: Prisma.TransactionClient,
  context: TenantContext,
  kind: DirectoryKind,
  row: Row,
  candidateId?: string,
) {
  const criteria = match(row);
  if (!criteria) return [];
  return findDirectoryRows(db, kind, {
    where: {
      ...readableDirectory(context, kind),
      ...criteria,
      id: candidateId ?? { not: row.id },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: candidateId ? 1 : 12,
  });
}

@Injectable()
export class DirectoryActionsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  bulk(scope: CollaborationScope, input: DirectoryBulk) {
    return this.transactions.run(
      scope,
      input.action === 'tag' ? 'activities.write' : 'crm.assign',
      async (db) => {
        const { organizationId } = scope.tenant;
        await requireDirectoryKind(
          this.authorization,
          scope.tenant,
          input.kind,
          db,
        );
        if (input.action === 'assign') {
          await this.authorization.require(
            scope.tenant,
            `${DIRECTORY_RESOURCES[input.kind]}.update`,
            db,
          );
          if (
            input.ownerMembershipId &&
            !(await db.organizationMembership.findUnique({
              where: {
                organizationId_id: {
                  organizationId,
                  id: input.ownerMembershipId,
                },
              },
              select: { id: true },
            }))
          )
            throw new NotFoundException();
        } else {
          await this.authorization.require(scope.tenant, 'activities.read', db);
        }
        const records = [];
        for (const selected of input.records) {
          const row = await requireDirectoryRow(
            db,
            scope.tenant,
            input.kind,
            selected.id,
          );
          requireRevision(row, selected.revision);
          if (input.action === 'assign' && 'status' in row)
            requireOpenLead(row.status);
          records.push(row);
        }
        const author =
          input.action === 'assign'
            ? null
            : await authorFields(db, scope.tenant);
        let changed = 0;
        for (const row of records) {
          if (input.action === 'assign') {
            if (row.ownerMembershipId === input.ownerMembershipId) continue;
            await writeDirectoryRow(db, input.kind, organizationId, row.id, {
              ownerMembershipId: input.ownerMembershipId,
            });
            await auditRecord(db, scope, `${input.kind}.assigned`, row.id);
          } else {
            const parent = { [PARENT_IDS[input.kind]]: row.id };
            if (
              await db.recordActivity.findFirst({
                where: {
                  organizationId,
                  ...parent,
                  kind: 'TAG',
                  title: { equals: input.title, mode: 'insensitive' },
                },
                select: { id: true },
              })
            )
              continue;
            const tag = await db.recordActivity.create({
              data: {
                organizationId,
                ...parent,
                ...author,
                kind: 'TAG',
                title: input.title,
              },
            });
            await auditRecord(db, scope, 'activity.created', tag.id);
            await auditRecord(db, scope, 'directory.tagged', row.id);
          }
          changed++;
        }
        return { changed };
      },
    );
  }

  async duplicates(context: TenantContext, kind: DirectoryKind, id: string) {
    await requireDirectoryKind(this.authorization, context, kind);
    const db = this.database.client;
    const row = await requireDirectoryRow(db, context, kind, id);
    const rows = await duplicateRows(db, context, kind, row);
    return { records: await presentDirectoryRows(db, context, kind, rows) };
  }

  merge(scope: CollaborationScope, input: DirectoryMerge) {
    return this.transactions.run(scope, 'directory.merge', async (db) => {
      const { organizationId } = scope.tenant;
      const { kind, keep, source } = input;
      await requireDirectoryKind(this.authorization, scope.tenant, kind, db);
      await this.authorization.require(
        scope.tenant,
        `${DIRECTORY_RESOURCES[kind]}.update`,
        db,
      );
      await this.authorization.require(
        scope.tenant,
        `${DIRECTORY_RESOURCES[kind]}.delete`,
        db,
      );
      const survivor = await requireDirectoryRow(
        db,
        scope.tenant,
        kind,
        keep.id,
      );
      const removed = await requireDirectoryRow(
        db,
        scope.tenant,
        kind,
        source.id,
      );
      requireRevision(survivor, keep.revision);
      requireRevision(removed, source.revision);
      if ('status' in survivor) requireOpenLead(survivor.status);
      if ('status' in removed) requireOpenLead(removed.status);
      if (
        !(await duplicateRows(db, scope.tenant, kind, survivor, removed.id))
          .length
      )
        throw new SafeProblem<CrmErrorCode>(
          'DIRECTORY_DUPLICATE_REQUIRED',
          409,
          'These records no longer match the duplicate rule.',
        );

      await this.mergeActivities(
        db,
        organizationId,
        kind,
        survivor.id,
        removed.id,
      );
      const row = await this.combineRecordValues(
        db,
        organizationId,
        survivor,
        removed,
      );
      await this.moveLinksAndDelete(
        db,
        organizationId,
        kind,
        survivor.id,
        removed.id,
      );
      await auditRecord(db, scope, 'directory.merged', survivor.id);
      const [record] = await presentDirectoryRows(db, scope.tenant, kind, [
        row,
      ]);
      return { record: record! };
    });
  }

  private async mergeActivities(
    db: Prisma.TransactionClient,
    organizationId: string,
    kind: DirectoryKind,
    keepId: string,
    sourceId: string,
  ) {
    const parent = PARENT_IDS[kind];
    const source = { organizationId, [parent]: sourceId };
    const target = { organizationId, [parent]: keepId };
    const files = await db.recordActivity.count({
      where: {
        organizationId,
        [parent]: { in: [keepId, sourceId] },
        kind: 'FILE',
      },
    });
    if (files > MAX_FILES_PER_RECORD)
      throw new SafeProblem<CrmErrorCode>(
        'DIRECTORY_MERGE_FILE_LIMIT',
        409,
        'Remove attachments until the combined record fits the ten-file limit.',
      );
    const tags = await db.recordActivity.findMany({
      where: { ...target, kind: 'TAG' },
      select: { title: true },
    });
    if (tags.length)
      await db.recordActivity.deleteMany({
        where: {
          ...source,
          kind: 'TAG',
          OR: tags.map(({ title }) => ({
            title: { equals: title, mode: 'insensitive' },
          })),
        },
      });
    await db.recordActivity.updateMany({
      where: source,
      data: { [parent]: keepId, revision: { increment: 1 } },
    });
  }

  private combineRecordValues(
    db: Prisma.TransactionClient,
    organizationId: string,
    survivor: Row,
    removed: Row,
  ) {
    const where = { organizationId_id: { organizationId, id: survivor.id } };
    const common = {
      directoryValues: {
        ...readDirectoryValues(removed),
        ...readDirectoryValues(survivor),
      },
      ownerMembershipId:
        survivor.ownerMembershipId ?? removed.ownerMembershipId,
      revision: { increment: 1 },
    };
    if ('status' in survivor && 'status' in removed) {
      return db.lead.update({
        where,
        data: {
          ...common,
          lastName: survivor.lastName || removed.lastName,
          phone: survivor.phone || removed.phone,
          title: survivor.title || removed.title,
          companyName: survivor.companyName || removed.companyName,
          source: survivor.source || removed.source,
        },
      });
    }
    if (
      'firstName' in survivor &&
      'companyId' in survivor &&
      'firstName' in removed &&
      'companyId' in removed
    ) {
      return db.contact.update({
        where,
        data: {
          ...common,
          lastName: survivor.lastName || removed.lastName,
          phone: survivor.phone || removed.phone,
          title: survivor.title || removed.title,
          companyId: survivor.companyId ?? removed.companyId,
        },
      });
    }
    if ('industry' in survivor && 'industry' in removed) {
      return db.company.update({
        where,
        data: {
          ...common,
          industry: survivor.industry || removed.industry,
          website: survivor.website || removed.website,
        },
      });
    }
    if ('pipelineId' in survivor && 'pipelineId' in removed) {
      return db.deal.update({
        where,
        data: {
          ...common,
          amount: survivor.amount ?? removed.amount,
          currency:
            survivor.amount || !removed.amount
              ? survivor.currency
              : removed.currency,
          expectedCloseDate:
            survivor.expectedCloseDate ?? removed.expectedCloseDate,
          contactId: survivor.contactId ?? removed.contactId,
        },
      });
    }
    throw new Error('Mismatched directory record kinds');
  }

  private async moveLinksAndDelete(
    db: Prisma.TransactionClient,
    organizationId: string,
    kind: DirectoryKind,
    keepId: string,
    sourceId: string,
  ) {
    const where = { organizationId_id: { organizationId, id: sourceId } };
    const revision = { increment: 1 };
    switch (kind) {
      case 'contact':
        await db.deal.updateMany({
          where: { organizationId, contactId: sourceId },
          data: { contactId: keepId, revision },
        });
        await db.lead.updateMany({
          where: { organizationId, convertedContactId: sourceId },
          data: { convertedContactId: keepId, revision },
        });
        await db.contact.delete({ where });
        break;
      case 'company':
        await db.contact.updateMany({
          where: { organizationId, companyId: sourceId },
          data: { companyId: keepId, revision },
        });
        await db.deal.updateMany({
          where: { organizationId, companyId: sourceId },
          data: { companyId: keepId, revision },
        });
        await db.lead.updateMany({
          where: { organizationId, convertedCompanyId: sourceId },
          data: { convertedCompanyId: keepId, revision },
        });
        await db.company.delete({ where });
        break;
      case 'lead':
        await db.lead.delete({ where });
        break;
      case 'deal':
        await db.deal.delete({ where });
        break;
    }
  }
}

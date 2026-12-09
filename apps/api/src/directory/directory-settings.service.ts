import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  directoryFiltersSchema,
  MAX_DIRECTORY_FIELDS,
  MAX_SAVED_VIEWS,
  type CrmErrorCode,
  type DirectoryFieldInput,
  type DirectoryFieldUpdate,
  type DirectoryKind,
  type DirectoryValuesInput,
  type DirectoryViewInput,
  type DirectoryViewUpdate,
} from '@crm/contracts';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { auditRecord, requireRevision } from '../crm/crm-records.js';
import { requireOpenLead } from '../crm/lead-lifecycle.js';
import type { DirectorySavedView, Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import {
  findActiveField,
  presentField,
  validateFieldValue,
} from './directory-fields.js';
import { requireDirectoryKind } from './directory-policy.js';
import {
  DIRECTORY_RESOURCES,
  presentDirectoryRows,
  readDirectoryValues,
  requireDirectoryRow,
  writeDirectoryRow,
} from './directory-records.js';

const limit = () =>
  new SafeProblem<CrmErrorCode>(
    'DIRECTORY_LIMIT',
    409,
    'The workspace directory limit has been reached.',
  );
const unavailable = () =>
  new SafeProblem<CrmErrorCode>(
    'DIRECTORY_NAME_UNAVAILABLE',
    409,
    'That name is already in use.',
  );
const saved = ({ id, name, kind, filters, revision }: DirectorySavedView) => ({
  id,
  name,
  kind,
  filters: directoryFiltersSchema.parse(filters),
  revision,
});

@Injectable()
export class DirectorySettingsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  async fields(context: TenantContext, kind: DirectoryKind) {
    await requireDirectoryKind(this.authorization, context, kind);
    const rows = await this.database.client.directoryField.findMany({
      where: {
        organizationId: context.organizationId,
        kind,
        organization: {
          AND: [
            scopedOrganization(context, 'directory.read'),
            scopedOrganization(context, `${DIRECTORY_RESOURCES[kind]}.read`),
            ...(kind === 'deal'
              ? [scopedOrganization(context, 'pipelines.read')]
              : []),
          ],
        },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_DIRECTORY_FIELDS * 2,
    });
    return { fields: rows.map(presentField) };
  }

  private async fieldAvailable(
    db: Prisma.TransactionClient,
    organizationId: string,
    kind: DirectoryKind,
    name: string,
    id?: string,
  ) {
    if (
      await db.directoryField.findFirst({
        where: {
          organizationId,
          kind,
          archivedAt: null,
          name: { equals: name, mode: 'insensitive' },
          ...(id ? { id: { not: id } } : {}),
        },
        select: { id: true },
      })
    )
      throw unavailable();
  }

  createField(scope: CollaborationScope, input: DirectoryFieldInput) {
    return this.transactions.run(scope, 'directory.configure', async (db) => {
      await requireDirectoryKind(
        this.authorization,
        scope.tenant,
        input.kind,
        db,
      );
      const { organizationId } = scope.tenant;
      const where = { organizationId, kind: input.kind };
      const count = await db.directoryField.count({ where });
      if (
        count >= MAX_DIRECTORY_FIELDS * 2 ||
        (await db.directoryField.count({
          where: { ...where, archivedAt: null },
        })) >= MAX_DIRECTORY_FIELDS
      )
        throw limit();
      await this.fieldAvailable(db, organizationId, input.kind, input.name);
      const row = await db.directoryField.create({
        data: { ...input, organizationId },
      });
      await auditRecord(db, scope, 'directory.field_created', row.id);
      return { field: presentField(row) };
    });
  }
  updateField(
    scope: CollaborationScope,
    id: string,
    input: DirectoryFieldUpdate,
  ) {
    return this.transactions.run(scope, 'directory.configure', async (db) => {
      const { organizationId } = scope.tenant;
      const where = { organizationId_id: { organizationId, id } };
      const current = await db.directoryField.findUnique({ where });
      if (!current) throw new NotFoundException();
      await requireDirectoryKind(
        this.authorization,
        scope.tenant,
        current.kind,
        db,
      );
      requireRevision(current, input.revision);
      if (
        current.name === input.name &&
        Boolean(current.archivedAt) === input.archived
      )
        return { field: presentField(current) };
      if (!input.archived) {
        await this.fieldAvailable(
          db,
          organizationId,
          current.kind,
          input.name,
          id,
        );
        if (
          current.archivedAt &&
          (await db.directoryField.count({
            where: { organizationId, kind: current.kind, archivedAt: null },
          })) >= MAX_DIRECTORY_FIELDS
        )
          throw limit();
      }
      const row = await db.directoryField.update({
        where,
        data: {
          name: input.name,
          archivedAt: input.archived
            ? (current.archivedAt ?? new Date())
            : null,
          revision: { increment: 1 },
        },
      });
      await auditRecord(db, scope, 'directory.field_updated', row.id);
      return { field: presentField(row) };
    });
  }

  values(scope: CollaborationScope, input: DirectoryValuesInput) {
    return this.transactions.run(
      scope,
      `${DIRECTORY_RESOURCES[input.kind]}.update`,
      async (db) => {
        const { organizationId } = scope.tenant;
        const row = await requireDirectoryRow(
          db,
          scope.tenant,
          input.kind,
          input.id,
        );
        requireRevision(row, input.revision);
        if ('status' in row) requireOpenLead(row.status);
        const values = readDirectoryValues(row);
        let changed = false;
        for (const [id, value] of Object.entries(input.values)) {
          const field = await findActiveField(db, scope.tenant, input.kind, id);
          if (value === null) {
            if (values[id] !== undefined) {
              delete values[id];
              changed = true;
            }
          } else if (validateFieldValue(field, value) !== values[id]) {
            values[id] = value;
            changed = true;
          }
        }
        const updated = changed
          ? await writeDirectoryRow(db, input.kind, organizationId, input.id, {
              directoryValues: values,
            })
          : row;
        if (changed)
          await auditRecord(db, scope, 'directory.values_updated', input.id);
        const [record] = await presentDirectoryRows(
          db,
          scope.tenant,
          input.kind,
          [updated],
        );
        return { record: record! };
      },
    );
  }

  async views(context: TenantContext, kind: DirectoryKind) {
    await requireDirectoryKind(this.authorization, context, kind);
    const rows = await this.database.client.directorySavedView.findMany({
      where: {
        organizationId: context.organizationId,
        membershipId: context.membershipId,
        kind,
        organization: {
          AND: [
            scopedOrganization(context, 'directory.read'),
            scopedOrganization(context, `${DIRECTORY_RESOURCES[kind]}.read`),
            ...(kind === 'deal'
              ? [scopedOrganization(context, 'pipelines.read')]
              : []),
          ],
        },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_SAVED_VIEWS,
    });
    return { views: rows.map(saved) };
  }

  private async viewName(
    db: Prisma.TransactionClient,
    context: TenantContext,
    kind: DirectoryKind,
    name: string,
    id?: string,
  ) {
    if (
      await db.directorySavedView.findFirst({
        where: {
          organizationId: context.organizationId,
          membershipId: context.membershipId,
          kind,
          name: { equals: name, mode: 'insensitive' },
          ...(id ? { id: { not: id } } : {}),
        },
        select: { id: true },
      })
    )
      throw unavailable();
  }

  createView(scope: CollaborationScope, input: DirectoryViewInput) {
    return this.transactions.run(scope, 'directory.read', async (db) => {
      const { organizationId, membershipId } = scope.tenant;
      await requireDirectoryKind(
        this.authorization,
        scope.tenant,
        input.kind,
        db,
      );
      if (
        (await db.directorySavedView.count({
          where: { organizationId, membershipId, kind: input.kind },
        })) >= MAX_SAVED_VIEWS
      )
        throw limit();
      await this.viewName(db, scope.tenant, input.kind, input.name);
      return {
        view: saved(
          await db.directorySavedView.create({
            data: { ...input, organizationId, membershipId },
          }),
        ),
      };
    });
  }
  updateView(
    scope: CollaborationScope,
    id: string,
    input: DirectoryViewUpdate,
  ) {
    return this.transactions.run(scope, 'directory.read', async (db) => {
      const { organizationId, membershipId } = scope.tenant;
      const where = {
        organizationId_membershipId_id: { organizationId, membershipId, id },
      };
      const row = await db.directorySavedView.findUnique({ where });
      if (!row) throw new NotFoundException();
      await requireDirectoryKind(
        this.authorization,
        scope.tenant,
        row.kind,
        db,
      );
      requireRevision(row, input.revision);
      await this.viewName(db, scope.tenant, row.kind, input.name, id);
      return {
        view: saved(
          await db.directorySavedView.update({
            where,
            data: {
              name: input.name,
              filters: input.filters,
              revision: { increment: 1 },
            },
          }),
        ),
      };
    });
  }
  removeView(scope: CollaborationScope, id: string, revision: number) {
    return this.transactions.run(scope, 'directory.read', async (db) => {
      const { organizationId, membershipId } = scope.tenant;
      const where = {
        organizationId_membershipId_id: { organizationId, membershipId, id },
      };
      const row = await db.directorySavedView.findUnique({ where });
      if (!row) throw new NotFoundException();
      await requireDirectoryKind(
        this.authorization,
        scope.tenant,
        row.kind,
        db,
      );
      requireRevision(row, revision);
      await db.directorySavedView.delete({ where });
      return { ok: true as const };
    });
  }
}

import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_LEAD_RESPONSE_MINUTES,
  type CrmErrorCode,
  type LeadSettings,
  type LeadSettingsUpdate,
} from '@crm/contracts';
import { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { scopedOrganization } from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { SafeProblem } from '../common/safe-problem.js';
import { writeAudit } from '../audit/audit-writer.js';

type Stored = { id: string; name: string; archivedAt: Date | null };
type Entry = { id?: string | undefined; name: string; archived: boolean };
const listOrder = [{ position: 'asc' as const }, { createdAt: 'asc' as const }];

async function readSettings(
  db: Prisma.TransactionClient,
  organizationId: string,
): Promise<LeadSettings> {
  const [setting, sources, reasons] = await Promise.all([
    db.organizationSetting.findUnique({
      where: { organizationId },
      select: { leadResponseMinutes: true, leadSettingsRevision: true },
    }),
    db.leadSource.findMany({ where: { organizationId }, orderBy: listOrder }),
    db.leadDisqualifyReason.findMany({
      where: { organizationId },
      orderBy: listOrder,
    }),
  ]);
  return {
    revision: setting?.leadSettingsRevision ?? 0,
    responseTargetMinutes:
      setting?.leadResponseMinutes ?? DEFAULT_LEAD_RESPONSE_MINUTES,
    sources: sources.map((source) => ({
      id: source.id,
      name: source.name,
      archived: source.archivedAt !== null,
    })),
    reasons: reasons.map((reason) => ({
      id: reason.id,
      name: reason.name,
      suggestReopenDays: reason.suggestReopenDays,
      archived: reason.archivedAt !== null,
    })),
  };
}

/**
 * Checks that the new list keeps every stored choice and names no unknown
 * one, then returns each stored choice's update and the choices to create.
 */
function planEntries<E extends Entry>(stored: Stored[], entries: E[]) {
  const byId = new Map(stored.map((row) => [row.id, row]));
  for (const entry of entries)
    if (entry.id && !byId.has(entry.id)) throw new NotFoundException();
  const kept = new Set(entries.flatMap((entry) => entry.id ?? []));
  if (stored.some((row) => !kept.has(row.id)))
    throw new SafeProblem<CrmErrorCode>(
      'LEAD_SETTINGS_IN_USE',
      409,
      'Archive a choice instead of removing it.',
    );
  const now = new Date();
  return entries.map((entry, position) => {
    const row = entry.id ? byId.get(entry.id)! : null;
    const archivedAt = entry.archived ? (row?.archivedAt ?? now) : null;
    return { entry, position, row, archivedAt };
  });
}

@Injectable()
export class LeadSettingsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  async read(context: TenantContext): Promise<LeadSettings> {
    const organization = await this.database.client.organization.findFirst({
      where: scopedOrganization(context, 'leads.read'),
      select: { id: true },
    });
    if (!organization) throw new NotFoundException();
    return readSettings(this.database.client, organization.id);
  }

  replace(
    scope: CollaborationScope,
    input: LeadSettingsUpdate,
  ): Promise<LeadSettings> {
    return this.transactions.run(scope, 'leads.configure', async (tx) => {
      const { organizationId } = scope.tenant;
      const setting = await tx.organizationSetting.findUnique({
        where: { organizationId },
        select: { leadSettingsRevision: true },
      });
      if ((setting?.leadSettingsRevision ?? 0) !== input.revision)
        throw new SafeProblem<CrmErrorCode>(
          'LEAD_SETTINGS_CONFLICT',
          409,
          'Someone changed these settings. Reload to see their version.',
        );
      const sources = planEntries(
        await tx.leadSource.findMany({ where: { organizationId } }),
        input.sources,
      );
      const reasons = planEntries(
        await tx.leadDisqualifyReason.findMany({ where: { organizationId } }),
        input.reasons,
      );
      // Renamed choices first take a placeholder, so names can swap places.
      const renamed = <T extends { entry: Entry; row: Stored | null }>(
        plan: T[],
      ) => plan.filter(({ entry, row }) => row && row.name !== entry.name);
      for (const { row } of renamed(sources))
        await tx.leadSource.update({
          where: { organizationId_id: { organizationId, id: row!.id } },
          data: { name: row!.id },
        });
      for (const { row } of renamed(reasons))
        await tx.leadDisqualifyReason.update({
          where: { organizationId_id: { organizationId, id: row!.id } },
          data: { name: row!.id },
        });
      for (const { entry, position, row, archivedAt } of sources) {
        const data = { name: entry.name, position, archivedAt };
        if (row)
          await tx.leadSource.update({
            where: { organizationId_id: { organizationId, id: row.id } },
            data,
          });
        else await tx.leadSource.create({ data: { organizationId, ...data } });
      }
      for (const { entry, position, row, archivedAt } of reasons) {
        const data = {
          name: entry.name,
          suggestReopenDays: entry.suggestReopenDays,
          position,
          archivedAt,
        };
        if (row)
          await tx.leadDisqualifyReason.update({
            where: { organizationId_id: { organizationId, id: row.id } },
            data,
          });
        else
          await tx.leadDisqualifyReason.create({
            data: { organizationId, ...data },
          });
      }
      // Leads keep the source as text, so a renamed source renames it there,
      // matched regardless of letter case and outer spaces.
      const renames = renamed(sources).map(({ entry, row }) => ({
        from: row!.name,
        to: entry.name,
      }));
      if (renames.length)
        await tx.$executeRaw`
          UPDATE "Lead" AS lead SET "source" = rename."to"
          FROM (VALUES ${Prisma.join(
            renames.map(({ from, to }) => Prisma.sql`(${from}, ${to})`),
          )}) AS rename("from", "to")
          WHERE lead."organizationId" = ${organizationId}::uuid
            AND lower(btrim(lead."source")) = lower(btrim(rename."from"))`;
      await tx.organizationSetting.upsert({
        where: { organizationId },
        create: {
          organizationId,
          leadResponseMinutes: input.responseTargetMinutes,
          leadSettingsRevision: input.revision + 1,
        },
        update: {
          leadResponseMinutes: input.responseTargetMinutes,
          leadSettingsRevision: { increment: 1 },
        },
      });
      await writeAudit(tx, {
        organizationId,
        actorUserId: scope.account.userId,
        action: 'lead_settings.updated',
        resourceId: organizationId,
        resourceLabel: 'Lead settings',
      });
      return readSettings(tx, organizationId);
    });
  }
}

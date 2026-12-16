import type { ActivityCountsQuery, ActivityRecord } from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { parentKey } from './activity-scope.js';

type FeedQuery = ActivityCountsQuery & { pinned?: 'true' | undefined };

/**
 * A company's timeline also gathers its contacts' and deals' entries, and a
 * contact's its deals'. Callers always combine this with `activityScope`, so
 * each gathered entry still needs the grant for its own parent.
 */
export function recordFilter(
  record: ActivityRecord,
  related: boolean,
): Prisma.RecordActivityWhereInput {
  if (!related) return parentKey(record);
  if (record.kind === 'company')
    return {
      OR: [
        { companyId: record.id },
        { contact: { companyId: record.id } },
        { deal: { companyId: record.id } },
      ],
    };
  if (record.kind === 'contact')
    return {
      OR: [{ contactId: record.id }, { deal: { contactId: record.id } }],
    };
  return parentKey(record);
}

const recordTypeFilter = {
  lead: { leadId: { not: null } },
  contact: { contactId: { not: null } },
  company: { companyId: { not: null } },
  deal: { dealId: { not: null } },
} satisfies Record<ActivityRecord['kind'], Prisma.RecordActivityWhereInput>;

/** The feed's filters other than type; each is its own condition. */
export function feedFilters(
  context: TenantContext,
  query: FeedQuery,
): Prisma.RecordActivityWhereInput[] {
  const where: Prisma.RecordActivityWhereInput[] = [];
  if (query.recordKind && query.recordId)
    where.push(
      recordFilter(
        { kind: query.recordKind, id: query.recordId },
        query.related === 'true',
      ),
    );
  if (query.author === 'me')
    where.push({ authorMembershipId: context.membershipId });
  else if (query.author === 'automation') where.push({ source: 'AUTOMATION' });
  else if (query.author) where.push({ authorMembershipId: query.author });
  if (query.recordType) where.push(recordTypeFilter[query.recordType]);
  if (query.from) where.push({ occurredAt: { gte: new Date(query.from) } });
  if (query.to) where.push({ occurredAt: { lt: new Date(query.to) } });
  if (query.outcome) where.push({ outcome: query.outcome });
  if (query.pinned) where.push({ pinnedAt: { not: null } });
  if (query.q)
    where.push({
      OR: [
        { title: { contains: query.q, mode: 'insensitive' } },
        { body: { contains: query.q, mode: 'insensitive' } },
      ],
    });
  return where;
}

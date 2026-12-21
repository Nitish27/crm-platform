import type {
  ActivityRecord,
  ActivityView,
  DealView,
  OpenTaskStatus,
  TaskStatus,
} from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { scopedOrganization } from '../authorization/authorization.service.js';
import { ownersFor } from '../crm/record-owners.js';

const person = { select: { id: true, firstName: true, lastName: true } };
const named = { select: { id: true, name: true } };
export const activityDisplay = {
  lead: person,
  contact: person,
  company: named,
  deal: {
    select: {
      id: true,
      name: true,
      amount: true,
      currency: true,
      stage: { select: { name: true } },
    },
  },
  file: { select: { size: true } },
} satisfies Prisma.RecordActivityInclude;
type DisplayRow = Prisma.RecordActivityGetPayload<{
  include: typeof activityDisplay;
}>;

export function activityParent(row: DisplayRow): ActivityView['record'] {
  if (row.lead)
    return {
      kind: 'lead',
      id: row.lead.id,
      name: [row.lead.firstName, row.lead.lastName].filter(Boolean).join(' '),
    };
  if (row.contact)
    return {
      kind: 'contact',
      id: row.contact.id,
      name: [row.contact.firstName, row.contact.lastName]
        .filter(Boolean)
        .join(' '),
    };
  if (row.company) return { kind: 'company', ...row.company };
  if (row.deal) {
    const { id, name, amount, currency, stage } = row.deal;
    return {
      kind: 'deal',
      id,
      name,
      deal: {
        amount: amount?.toFixed(2) ?? null,
        currency: currency as DealView['currency'],
        stage: stage.name,
      },
    };
  }
  throw new Error('Activity parent is missing');
}

export const taskStatus = (row: {
  stage: OpenTaskStatus;
  completedAt: Date | null;
}): TaskStatus => (row.completedAt ? 'DONE' : row.stage);

export function activityRecord(row: DisplayRow): ActivityRecord {
  const { kind, id } = activityParent(row);
  return { kind, id };
}

/** The author columns every member-created activity stores. */
export async function authorFields(
  tx: Prisma.TransactionClient,
  context: TenantContext,
) {
  const member = await tx.organizationMembership.findUniqueOrThrow({
    where: {
      organizationId_id: {
        organizationId: context.organizationId,
        id: context.membershipId,
      },
    },
    select: { user: { select: { name: true } } },
  });
  return {
    authorMembershipId: context.membershipId,
    authorName: member.user.name.slice(0, 100),
  };
}

type AuthorRow = {
  authorMembershipId: string | null;
  authorName: string | null;
};

/**
 * Names follow the members boundary: a reader needs `members.read` to see
 * who added an entry, except for entries they added themselves. A current
 * member shows their current name; a removed one keeps the stored copy.
 */
async function authorsFor(
  db: Prisma.TransactionClient,
  context: TenantContext,
  rows: AuthorRow[],
) {
  const live = await ownersFor(
    db,
    context,
    rows.map((row) => ({ ownerMembershipId: row.authorMembershipId })),
  );
  const seesRemoved =
    rows.some((row) => !row.authorMembershipId && row.authorName) &&
    (await db.organization.count({
      where: scopedOrganization(context, 'members.read'),
    })) > 0;
  return (row: AuthorRow): ActivityView['author'] => {
    if (row.authorMembershipId) {
      const member = live({ ownerMembershipId: row.authorMembershipId });
      if (member) return { membershipId: member.id, name: member.name };
      return row.authorMembershipId === context.membershipId && row.authorName
        ? { membershipId: context.membershipId, name: row.authorName }
        : null;
    }
    return seesRemoved && row.authorName
      ? { membershipId: null, name: row.authorName }
      : null;
  };
}

export async function presentActivities(
  db: Prisma.TransactionClient,
  context: TenantContext,
  rows: DisplayRow[],
): Promise<ActivityView[]> {
  const [assignee, author] = await Promise.all([
    ownersFor(
      db,
      context,
      rows.map((row) => ({ ownerMembershipId: row.assigneeMembershipId })),
    ),
    authorsFor(db, context, rows),
  ]);
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    dueDate: row.dueDate?.toISOString().slice(0, 10) ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    status: row.kind === 'TASK' ? taskStatus(row) : null,
    priority: row.kind === 'TASK' ? row.priority : null,
    revision: row.revision,
    record: activityParent(row),
    assignee: assignee({ ownerMembershipId: row.assigneeMembershipId }),
    file: row.file ? { name: row.title, size: row.file.size } : null,
    author: row.source === 'AUTOMATION' ? null : author(row),
    source: row.source,
    occurredAt: row.occurredAt.toISOString(),
    outcome: row.outcome,
    direction: row.direction,
    durationMinutes: row.durationMinutes,
    pinned: row.pinnedAt !== null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function activityResult(
  db: Prisma.TransactionClient,
  context: TenantContext,
  row: DisplayRow,
) {
  const [activity] = await presentActivities(db, context, [row]);
  return { activity: activity! };
}

import type {
  ActivityRecord,
  ActivityView,
  DealView,
  OpenTaskStatus,
  TaskStatus,
} from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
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

export async function presentActivities(
  db: Prisma.TransactionClient,
  context: TenantContext,
  rows: DisplayRow[],
): Promise<ActivityView[]> {
  const assignee = await ownersFor(
    db,
    context,
    rows.map((row) => ({ ownerMembershipId: row.assigneeMembershipId })),
  );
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

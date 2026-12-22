import { leadScoreSnapshotSchema, type LeadView } from '@crm/contracts';
import type { Lead, Prisma } from '../generated/prisma/client.js';
import { scopedOrganization } from '../authorization/authorization.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { ownersFor } from './record-owners.js';

type LeadTouch = NonNullable<LeadView['lastTouch']>;
function lastTouch(
  touch:
    | {
        kind: string;
        outcome: LeadTouch['outcome'];
        direction: LeadTouch['direction'];
        occurredAt: Date;
      }
    | undefined,
): LeadView['lastTouch'] {
  if (!touch || (touch.kind !== 'CALL' && touch.kind !== 'MEETING'))
    return null;
  return {
    kind: touch.kind,
    outcome: touch.outcome,
    direction: touch.direction,
    occurredAt: touch.occurredAt.toISOString(),
  };
}
function nextTask(
  task: { id: string; title: string; dueDate: Date | null } | undefined,
): LeadView['nextTask'] {
  return task
    ? {
        id: task.id,
        title: task.title,
        dueDate: task.dueDate?.toISOString().slice(0, 10) ?? null,
      }
    : null;
}

export async function presentLeads(
  db: Prisma.TransactionClient,
  context: TenantContext,
  rows: Lead[],
): Promise<LeadView[]> {
  const contactIds = rows.flatMap((row) =>
    row.convertedContactId ? [row.convertedContactId] : [],
  );
  const companyIds = rows.flatMap((row) =>
    row.convertedCompanyId ? [row.convertedCompanyId] : [],
  );
  const { organizationId } = context;

  const [owner, contacts, companies] = await Promise.all([
    ownersFor(db, context, rows),
    contactIds.length
      ? db.contact.findMany({
          where: {
            organizationId,
            id: { in: contactIds },
            organization: scopedOrganization(context, 'contacts.read'),
          },
          select: { id: true, firstName: true, lastName: true },
        })
      : [],
    companyIds.length
      ? db.company.findMany({
          where: {
            organizationId,
            id: { in: companyIds },
            organization: scopedOrganization(context, 'companies.read'),
          },
          select: { id: true, name: true },
        })
      : [],
  ]);
  const reasonIds = [
    ...new Set(rows.flatMap((row) => row.disqualifyReasonId ?? [])),
  ];
  const reasons = reasonIds.length
    ? await db.leadDisqualifyReason.findMany({
        where: {
          organizationId,
          id: { in: reasonIds },
          organization: scopedOrganization(context, 'leads.read'),
        },
        select: { id: true, name: true },
      })
    : [];
  const reasonById = new Map(reasons.map((reason) => [reason.id, reason]));
  // Touches and tasks follow the activity boundary, like the activity log.
  const leadIds = rows.map(({ id }) => id);
  const activities = {
    organizationId,
    leadId: { in: leadIds },
    organization: scopedOrganization(context, 'activities.read'),
  };
  const [touches, tasks] = leadIds.length
    ? await Promise.all([
        db.recordActivity.findMany({
          where: { ...activities, kind: { in: ['CALL', 'MEETING'] } },
          orderBy: [{ leadId: 'asc' }, { occurredAt: 'desc' }, { id: 'desc' }],
          distinct: ['leadId'],
          select: {
            leadId: true,
            kind: true,
            outcome: true,
            direction: true,
            occurredAt: true,
          },
        }),
        db.recordActivity.findMany({
          where: { ...activities, kind: 'TASK', completedAt: null },
          orderBy: [
            { leadId: 'asc' },
            { dueDate: { sort: 'asc', nulls: 'last' } },
            { createdAt: 'asc' },
            { id: 'asc' },
          ],
          distinct: ['leadId'],
          select: { id: true, leadId: true, title: true, dueDate: true },
        }),
      ])
    : [[], []];
  const touchByLead = new Map(touches.map((touch) => [touch.leadId, touch]));
  const taskByLead = new Map(tasks.map((task) => [task.leadId, task]));
  const scores = rows.length
    ? await db.leadScore.findMany({
        where: {
          organizationId,
          leadId: { in: rows.map(({ id }) => id) },
          lead: { organization: scopedOrganization(context, 'leads.read') },
        },
        select: { leadId: true, snapshot: true },
      })
    : [];
  const scoreByLead = new Map(
    scores.map(({ leadId, snapshot }) => [
      leadId,
      leadScoreSnapshotSchema.safeParse(snapshot).data,
    ]),
  );
  const contactById = new Map(
    contacts.map(({ id, firstName, lastName }) => [
      id,
      { id, name: [firstName, lastName].filter(Boolean).join(' ') },
    ]),
  );
  const companyById = new Map(
    companies.map((company) => [company.id, company]),
  );
  return rows.map((row) => ({
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    title: row.title,
    companyName: row.companyName,
    source: row.source,
    status: row.status,
    score: scoreByLead.get(row.id) ?? null,
    convertedAt: row.convertedAt?.toISOString() ?? null,
    convertedContact: contactById.get(row.convertedContactId ?? '') ?? null,
    convertedCompany: companyById.get(row.convertedCompanyId ?? '') ?? null,
    owner: owner(row),
    statusChangedAt: row.statusChangedAt.toISOString(),
    firstTouchAt: row.firstTouchAt?.toISOString() ?? null,
    reopenCount: row.reopenCount,
    disqualification:
      row.status === 'DISQUALIFIED'
        ? {
            reason: reasonById.get(row.disqualifyReasonId ?? '') ?? null,
            note: row.disqualifyNote,
            reopenOn: row.reopenOn?.toISOString().slice(0, 10) ?? null,
          }
        : null,
    lastTouch: lastTouch(touchByLead.get(row.id)),
    nextTask: nextTask(taskByLead.get(row.id)),
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function leadResult(
  db: Prisma.TransactionClient,
  context: TenantContext,
  row: Lead,
) {
  const [lead] = await presentLeads(db, context, [row]);
  return { lead: lead! };
}

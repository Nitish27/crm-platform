import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_LEAD_RESPONSE_MINUTES,
  MAX_LEAD_COUNT,
  MAX_LEAD_HISTORY,
  MAX_LEAD_MATCHES,
  MIN_LEAD_MATCH_DIGITS,
  OPEN_LEAD_STATUSES,
  type LeadCounts,
  type LeadCountsQuery,
  type LeadHistory,
  type LeadListView,
  type LeadMatches,
  type LeadMatchQuery,
  type LeadQuery,
  type LeadQueue,
} from '@crm/contracts';
import { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { pageCursor } from '../collaboration/collaboration.repository.js';
import { workspaceDay } from '../activities/workspace-day.js';
import { invalidCursor } from './crm-records.js';
import { leadResult, presentLeads } from './leads.presenter.js';
import { ownerPredicate, ownersFor } from './record-owners.js';
import { leadOrder, leadQueueWhere, leadViewWhere } from './lead-inbox.js';

const scope = (context: TenantContext) => ({
  organizationId: context.organizationId,
  organization: scopedOrganization(context, 'leads.read'),
});
const searchWhere = (q: string): Prisma.LeadWhereInput =>
  q
    ? {
        AND: q.split(/\s+/).map((word) => ({
          OR: ['firstName', 'lastName', 'email', 'companyName', 'source'].map(
            (field) => ({ [field]: { contains: word, mode: 'insensitive' } }),
          ),
        })),
      }
    : {};
const personName = (row: {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
}) =>
  [row.firstName, row.lastName].filter(Boolean).join(' ') ||
  row.email ||
  row.phone ||
  'Unnamed lead';
const digits = (value: string | undefined) => (value ?? '').replace(/\D/g, '');

@Injectable()
export class LeadsRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  /** The workspace day, response target and whether tasks can be read. */
  private async clock(context: TenantContext) {
    const db = this.database.client;
    const [day, setting, grants] = await Promise.all([
      workspaceDay(db, context.organizationId),
      db.organizationSetting.findUnique({
        where: { organizationId: context.organizationId },
        select: { leadResponseMinutes: true },
      }),
      this.authorization.permissions(context),
    ]);
    return {
      day: day.day,
      at: {
        now: new Date(),
        today: day.date,
        responseMinutes:
          setting?.leadResponseMinutes ?? DEFAULT_LEAD_RESPONSE_MINUTES,
        readsActivities: grants.includes('activities.read'),
      },
    };
  }

  private baseWhere(
    context: TenantContext,
    query: Pick<LeadQuery, 'q' | 'owner' | 'status'>,
  ): Prisma.LeadWhereInput[] {
    return [
      scope(context),
      ownerPredicate(context, query.owner),
      query.status ? { status: query.status } : {},
      searchWhere(query.q),
    ];
  }

  async list(context: TenantContext, query: LeadQuery) {
    await this.authorization.require(context, 'leads.read');
    const db = this.database.client;
    const { day, at } = await this.clock(context);
    const where: Prisma.LeadWhereInput = {
      AND: [
        ...this.baseWhere(context, query),
        leadViewWhere(context, query.view),
        query.queue ? leadQueueWhere(query.queue, at) : {},
      ],
    };
    if (
      query.cursor &&
      !(await db.lead.findFirst({
        where: { AND: [where, { id: query.cursor }] },
        select: { id: true },
      }))
    )
      throw invalidCursor();
    const [total, rows] = await Promise.all([
      db.lead.count({ where }),
      db.lead.findMany({
        where,
        orderBy: leadOrder(query.sort),
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        take: query.limit + 1,
      }),
    ]);
    return {
      total,
      nextCursor: pageCursor(rows, query.limit),
      leads: await presentLeads(db, context, rows.slice(0, query.limit)),
      today: day,
      responseTargetMinutes: at.responseMinutes,
    };
  }

  /** View, chip and status counts for the current search, stopping past 1,000. */
  async counts(
    context: TenantContext,
    query: LeadCountsQuery,
  ): Promise<LeadCounts> {
    await this.authorization.require(context, 'leads.read');
    const db = this.database.client;
    const { at } = await this.clock(context);
    const base = this.baseWhere(context, query);
    const inView = [...base, leadViewWhere(context, query.view)];
    const count = (...where: Prisma.LeadWhereInput[]) =>
      db.lead.count({ where: { AND: where }, take: MAX_LEAD_COUNT + 1 });
    const views = ['mine', 'unassigned', 'open', 'closed'] as const;
    const queues: LeadQueue[] = [
      'first_touch',
      'over_target',
      'no_next_step',
      'follow_up_due',
    ];
    const [viewCounts, queueCounts, statusCounts] = await Promise.all([
      Promise.all(
        views.map((view: LeadListView) =>
          count(...base, leadViewWhere(context, view)),
        ),
      ),
      Promise.all(
        queues.map((queue) => count(...inView, leadQueueWhere(queue, at))),
      ),
      Promise.all(
        OPEN_LEAD_STATUSES.map((status) => count(...inView, { status })),
      ),
    ]);
    const zip = <K extends string>(keys: readonly K[], values: number[]) =>
      Object.fromEntries(
        keys.map((key, index) => [key, values[index]!]),
      ) as Record<K, number>;
    return {
      views: zip(views, viewCounts),
      queues: zip(queues, queueCounts),
      statuses: zip(OPEN_LEAD_STATUSES, statusCounts),
    };
  }

  /**
   * Open leads and contacts that may be the same person: the same email, the
   * same phone digits (seven or more), or the same first name, last name and
   * company. Contacts need `contacts.read`.
   */
  async matches(
    context: TenantContext,
    query: LeadMatchQuery,
  ): Promise<LeadMatches> {
    await this.authorization.require(context, 'leads.read');
    const db = this.database.client;
    const { organizationId } = context;
    const email = query.email?.trim().toLowerCase() ?? '';
    const phone = digits(query.phone);
    const byPhone = phone.length >= MIN_LEAD_MATCH_DIGITS;
    const [leadPhones, contactPhones] = byPhone
      ? await Promise.all([
          db.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "Lead"
            WHERE "organizationId" = ${organizationId}::uuid
              AND regexp_replace("phone", '\\D', '', 'g') = ${phone}
            LIMIT 50`,
          db.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "Contact"
            WHERE "organizationId" = ${organizationId}::uuid
              AND regexp_replace("phone", '\\D', '', 'g') = ${phone}
            LIMIT 50`,
        ])
      : [[], []];
    const named =
      query.firstName && query.lastName && query.companyName
        ? {
            firstName: { equals: query.firstName, mode: 'insensitive' },
            lastName: { equals: query.lastName, mode: 'insensitive' },
            companyName: { equals: query.companyName, mode: 'insensitive' },
          }
        : null;
    const leadRules: Prisma.LeadWhereInput[] = [
      ...(email
        ? [{ email: { equals: email, mode: 'insensitive' as const } }]
        : []),
      ...(leadPhones.length
        ? [{ id: { in: leadPhones.map((row) => row.id) } }]
        : []),
      ...(named ? [named as Prisma.LeadWhereInput] : []),
    ];
    const contactRules: Prisma.ContactWhereInput[] = [
      ...(email
        ? [{ email: { equals: email, mode: 'insensitive' as const } }]
        : []),
      ...(contactPhones.length
        ? [{ id: { in: contactPhones.map((row) => row.id) } }]
        : []),
    ];
    const [leads, contacts, grants] = await Promise.all([
      leadRules.length
        ? db.lead.findMany({
            where: {
              ...scope(context),
              status: { in: [...OPEN_LEAD_STATUSES] },
              OR: leadRules,
              ...(query.excludeLeadId
                ? { id: { not: query.excludeLeadId } }
                : {}),
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: MAX_LEAD_MATCHES,
          })
        : [],
      contactRules.length
        ? db.contact.findMany({
            where: {
              organizationId,
              organization: scopedOrganization(context, 'contacts.read'),
              OR: contactRules,
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: MAX_LEAD_MATCHES,
            include: { company: { select: { name: true } } },
          })
        : [],
      this.authorization.permissions(context),
    ]);
    const owner = await ownersFor(db, context, leads);
    const readsCompanies = grants.includes('companies.read');
    return {
      leads: leads.map((row) => ({
        id: row.id,
        name: personName(row),
        status: row.status,
        owner: owner(row),
      })),
      contacts: contacts.map((row) => ({
        id: row.id,
        name: personName(row),
        company: readsCompanies ? (row.company?.name ?? null) : null,
      })),
    };
  }

  /**
   * A lead's status moves, newest first. Names follow the members boundary,
   * as activity authors do; a reopen without an actor reads "Automation".
   */
  async history(context: TenantContext, id: string): Promise<LeadHistory> {
    await this.authorization.require(context, 'leads.read');
    const db = this.database.client;
    const lead = await db.lead.findFirst({
      where: { ...scope(context), id },
      select: { id: true },
    });
    if (!lead) throw new NotFoundException();
    const changes = await db.leadStatusChange.findMany({
      where: {
        organizationId: context.organizationId,
        leadId: lead.id,
        lead: { organization: scopedOrganization(context, 'leads.read') },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MAX_LEAD_HISTORY,
      include: { reason: { select: { id: true, name: true } } },
    });
    const live = await ownersFor(
      db,
      context,
      changes.map((change) => ({
        ownerMembershipId: change.actorMembershipId,
      })),
    );
    const readsMembers =
      (await db.organization.count({
        where: scopedOrganization(context, 'members.read'),
      })) > 0;
    const actorName = (change: (typeof changes)[number]) => {
      if (change.actorMembershipId) {
        const member = live({ ownerMembershipId: change.actorMembershipId });
        if (member) return member.name;
        return change.actorMembershipId === context.membershipId
          ? change.actorName
          : null;
      }
      if (change.actorName) return readsMembers ? change.actorName : null;
      return change.cause === 'REOPEN' ? 'Automation' : null;
    };
    return {
      changes: changes.map((change) => ({
        id: change.id,
        from: change.fromStatus,
        to: change.toStatus,
        cause: change.cause,
        actorName: actorName(change),
        reason: change.reason,
        at: change.createdAt.toISOString(),
      })),
    };
  }

  async detail(context: TenantContext, id: string) {
    await this.authorization.require(context, 'leads.read');
    const db = this.database.client;
    const row = await db.lead.findFirst({ where: { ...scope(context), id } });
    if (!row) throw new NotFoundException();
    return leadResult(db, context, row);
  }
}

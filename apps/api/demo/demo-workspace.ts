import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  LEAD_SCORE_MODEL,
  directoryFiltersSchema,
  leadScoreSnapshotSchema,
  meetingRecapSchema,
  workflowDefinitionSchema,
  type AuditAction,
  type DirectoryFieldInput,
  type LeadStatus,
  type ReportInput,
  type WorkflowInput,
} from '@crm/contracts';
import { dayBounds, localDay } from '../src/activities/workspace-day.js';
import { writeAudit } from '../src/audit/audit-writer.js';
import { hashPassword } from '../src/auth/password.js';
import { createDefaultRoles } from '../src/authorization/default-roles.js';
import { newTrialEnd } from '../src/billing/entitlements.js';
import { estimateLeadScore } from '../src/crm/lead-score-model.js';
import { createStarterPipeline } from '../src/crm/pipeline-defaults.js';
import { createDefaultLeadSettings } from '../src/crm/lead-settings-defaults.js';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { computeReport } from '../src/reporting/report-data.js';
import { nextReportAt } from '../src/reporting/reporting.service.js';
import * as content from './content.js';

export const DEMO_NAME = 'Brightwave Software';
export const DEMO_SLUG = 'brightwave-demo';
// Marks the workspace as seeded, so a reset can never match a real one.
const DEMO_REQUEST_KEY = '5eedde30-0000-4000-8000-000000000001';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

type Tx = Prisma.TransactionClient;
type ParentKey = 'leadId' | 'contactId' | 'companyId' | 'dealId';

/** Repeatable choices: the same seed always gives the same mix of records. */
function createRandom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const integer = (min: number, max: number) =>
    min + Math.floor(next() * (max - min + 1));
  return {
    integer,
    chance: (share: number) => next() < share,
    between: (from: Date, to: Date) =>
      new Date(from.getTime() + next() * (to.getTime() - from.getTime())),
    pick: <T>(items: readonly T[]) => at(items, integer(0, items.length - 1)),
  };
}

/** Wraps around, so callers can cycle through a list. */
function at<T>(items: readonly T[], index: number): T {
  if (!items.length) throw new Error('Demo content is missing');
  return items[index % items.length] as T;
}

const host = (company: string) =>
  company
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-|-$/g, '') + '.example';
const mailbox = (first: string, last: string) =>
  [first, last]
    .filter(Boolean)
    .join('.')
    .normalize('NFD')
    .replace(/[^a-z.]/gi, '')
    .toLowerCase();

/** An outcome by position, and a summary written for it. */
function pickLog<Outcome extends string>(
  order: readonly Outcome[],
  logs: Record<Outcome, [title: string, body: string][]>,
  index: number,
) {
  const outcome = at(order, index);
  const [title, body] = at(logs[outcome], index);
  return { outcome, title, body };
}

export async function removeDemoWorkspace(tx: Tx) {
  const marker = await tx.organizationCreation.findFirst({
    where: { requestKey: DEMO_REQUEST_KEY },
    select: { organizationId: true },
  });
  if (!marker) return false;
  const where = { organizationId: marker.organizationId };
  // Records that restrict deletion of their parents go first.
  await tx.invitation.deleteMany({ where });
  await tx.deal.deleteMany({ where });
  await tx.lead.deleteMany({ where });
  await tx.contact.deleteMany({ where });
  await tx.company.deleteMany({ where });
  await tx.organizationMembership.deleteMany({ where });
  await tx.organization.delete({ where: { id: marker.organizationId } });
  await tx.user.deleteMany({
    where: {
      email: { endsWith: '@' + content.DEMO_DOMAIN },
      memberships: { none: {} },
    },
  });
  return true;
}

export async function seedDemoWorkspace(
  db: PrismaClient,
  options: { ownerEmail: string; timeZone: string; reset?: boolean },
) {
  // Teammates get an unknown password. Password reset through Mailpit is the
  // only way to sign in as one.
  const passwordHash = await hashPassword(randomBytes(32).toString('hex'));
  return db.$transaction(
    async (tx) => {
      const owner = await tx.user.findUnique({
        where: { email: options.ownerEmail },
        select: { id: true, emailVerifiedAt: true },
      });
      if (!owner?.emailVerifiedAt)
        throw new Error(
          `No verified account uses ${options.ownerEmail}. Sign up and verify it first, or pass --owner with another account.`,
        );
      if (options.reset) await removeDemoWorkspace(tx);
      if (await tx.organization.findUnique({ where: { slug: DEMO_SLUG } }))
        throw new Error(
          `The ${DEMO_SLUG} workspace already exists. Pass --reset to delete and rebuild the demo workspace.`,
        );
      return build(tx, owner.id, options.timeZone, passwordHash);
    },
    { maxWait: 10_000, timeout: 120_000 },
  );
}

async function build(
  tx: Tx,
  ownerUserId: string,
  timeZone: string,
  passwordHash: string,
) {
  const now = new Date();
  const random = createRandom(2026);
  const today = new Date(localDay(timeZone, now) + 'T00:00:00.000Z');
  const date = (offset: number) => new Date(today.getTime() + offset * DAY);
  const ago = (days: number) => new Date(now.getTime() - days * DAY);
  const clock = (offset: number, hours: number) =>
    new Date(
      dayBounds(
        timeZone,
        date(offset).toISOString().slice(0, 10),
      ).gte.getTime() +
        hours * HOUR,
    );
  const month = (offset: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));

  // Workspace, people and teams
  const createdAt = ago(240);
  const organization = await tx.organization.create({
    data: { name: DEMO_NAME, slug: DEMO_SLUG, createdAt },
  });
  const organizationId = organization.id;
  await tx.workspaceBilling.create({
    data: { organizationId, trialEndsAt: newTrialEnd(now) },
  });
  await tx.organizationSetting.create({
    data: { organizationId, timeZone, reviewedAt: createdAt },
  });
  await tx.organizationCreation.create({
    data: {
      userId: ownerUserId,
      organizationId,
      requestKey: DEMO_REQUEST_KEY,
      requestHash: createHash('sha256').update(DEMO_SLUG).digest('hex'),
    },
  });
  const roles = await createDefaultRoles(tx, organizationId);
  await createDefaultLeadSettings(tx, organizationId);
  // The demo's own sources join the defaults, as the migration adds sources in use.
  const listed = new Set(
    (await tx.leadSource.findMany({ where: { organizationId } })).map(
      (source) => source.name.toLowerCase(),
    ),
  );
  await tx.leadSource.createMany({
    data: content.LEAD_SOURCES.filter(
      (name) => !listed.has(name.toLowerCase()),
    ).map((name, index) => ({
      organizationId,
      name,
      position: listed.size + index,
    })),
  });
  const reasons = await tx.leadDisqualifyReason.findMany({
    where: { organizationId },
    orderBy: { position: 'asc' },
  });
  const reasonNamed = (name: string) => {
    const reason = reasons.find((entry) => entry.name === name);
    if (!reason) throw new Error(`The ${name} reason is missing`);
    return reason;
  };
  const roleId = (key: string) => {
    const role = roles.find((entry) => entry.key === key);
    if (!role) throw new Error(`The ${key} role is missing`);
    return role.id;
  };
  const addMember = (userId: string, role: string, joined: Date) =>
    tx.organizationMembership.create({
      data: {
        organizationId,
        userId,
        roleId: roleId(role),
        createdAt: joined,
      },
      select: { id: true, userId: true },
    });
  const owner = await addMember(ownerUserId, 'OWNER', createdAt);
  const members = [owner];
  const names = new Map([
    [
      owner.id,
      (
        await tx.user.findUniqueOrThrow({
          where: { id: ownerUserId },
          select: { name: true },
        })
      ).name,
    ],
  ]);
  for (const [index, { name, role }] of content.TEAMMATES.entries()) {
    const email = `${mailbox(name.replace(' ', '.'), '')}@${content.DEMO_DOMAIN}`;
    const user = await tx.user.upsert({
      where: { email },
      update: {},
      create: { email, name, passwordHash, emailVerifiedAt: createdAt },
    });
    const member = await addMember(user.id, role, ago(230 - index * 18));
    members.push(member);
    names.set(member.id, name);
  }
  // The Viewer is last and never owns work.
  const sellers = members.slice(0, -1);
  const seller = () => (random.chance(0.3) ? owner : random.pick(sellers));

  const audit = async (
    action: AuditAction,
    resourceId: string,
    resourceLabel: string,
    createdAt: Date,
    actor = random.pick(sellers),
  ) => {
    const { id } = await writeAudit(tx, {
      organizationId,
      actorUserId: actor.userId,
      action,
      resourceId,
      resourceLabel,
    });
    await tx.auditLog.update({ where: { id }, data: { createdAt } });
  };
  await audit(
    'workspace.created',
    organizationId,
    organization.name,
    createdAt,
    owner,
  );
  for (const [index, team] of content.TEAMS.entries()) {
    const added = ago(200 - index * 60);
    const { id: teamId } = await tx.team.create({
      data: {
        organizationId,
        name: team.name,
        description: team.description,
        createdAt: added,
      },
    });
    await tx.teamMembership.createMany({
      data: team.members.map((member) => ({
        organizationId,
        teamId,
        organizationMembershipId: at(members, member).id,
        createdAt: added,
      })),
    });
    await audit('team.created', teamId, team.name, added, owner);
    if (team.members.includes(0))
      await tx.notification.create({
        data: {
          organizationId,
          teamId,
          userId: owner.userId,
          recipientMembershipId: owner.id,
          createdAt: ago(index * 2 + 0.1),
          readAt: index === 0 ? null : index === 1 ? now : null,
        },
      });
  }
  for (const [index, [name, role, expires]] of (
    [
      ['nadia.rahman', 'MEMBER', 5],
      ['oscar.bell', 'MANAGER', 2],
      ['piper.young', 'VIEWER', -3],
    ] as const
  ).entries())
    await tx.invitation.create({
      data: {
        organizationId,
        email: `${name}@${content.DEMO_DOMAIN}`,
        roleId: roleId(role),
        inviterMembershipId: owner.id,
        // Only the hash of a discarded value, so this link cannot be used.
        tokenHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
        expiresAt: date(expires),
        createdAt: ago(index + 2),
      },
    });

  // Custom fields
  const field = async (
    kind: DirectoryFieldInput['kind'],
    name: string,
    type: DirectoryFieldInput['type'],
    options: string[] = [],
    archivedAt: Date | null = null,
  ) =>
    (
      await tx.directoryField.create({
        data: { organizationId, kind, name, type, options, archivedAt },
      })
    ).id;
  const tiers = ['Enterprise', 'Mid-market', 'Small business'];
  const channels = ['Email', 'Phone', 'Video call'];
  const dealTypes = ['New business', 'Expansion', 'Renewal'];
  const tierField = await field('company', 'Tier', 'select', tiers);
  const employeesField = await field('company', 'Employees', 'number');
  const sinceField = await field('company', 'Customer since', 'date');
  const channelField = await field(
    'contact',
    'Preferred channel',
    'select',
    channels,
  );
  const newsletterField = await field('contact', 'Newsletter', 'boolean');
  const budgetField = await field('lead', 'Budget confirmed', 'boolean');
  const dealTypeField = await field('deal', 'Deal type', 'select', dealTypes);
  const competitorField = await field('deal', 'Competitor', 'text');
  await field('deal', 'Old region code', 'text', [], ago(30));

  // Companies and contacts
  const companies = content.COMPANIES.map(([name, industry]) => {
    const created = random.between(ago(230), ago(4));
    return {
      id: randomUUID(),
      organizationId,
      name,
      industry,
      website: industry ? `https://${host(name)}` : '',
      ownerMembershipId: random.chance(0.9) ? seller().id : null,
      directoryValues: industry
        ? {
            [tierField]: random.pick(tiers),
            [employeesField]: random.integer(2, 900) * 10,
            ...(random.chance(0.5) && {
              [sinceField]: created.toISOString().slice(0, 10),
            }),
          }
        : {},
      createdAt: created,
      updatedAt: random.between(created, now),
    };
  });
  await tx.company.createMany({ data: companies });

  let people = 0;
  const person = () => {
    const index = people++;
    return {
      firstName: at(content.FIRST_NAMES, index),
      // The list lengths share no factor, so full names repeat only after 700.
      lastName: at(content.LAST_NAMES, index),
    };
  };
  const phone = () => `+1 555 01${random.integer(10, 99)}`;
  const contacts = companies.flatMap((company) =>
    Array.from({ length: random.integer(1, 4) }, () => {
      const name = person();
      const created = random.between(company.createdAt, now);
      return {
        id: randomUUID(),
        organizationId,
        companyId: company.id as string | null,
        ...name,
        email: `${mailbox(name.firstName, name.lastName)}@${host(company.name)}`,
        phone: random.chance(0.75) ? phone() : '',
        title: random.pick(content.JOB_TITLES),
        ownerMembershipId: company.ownerMembershipId,
        directoryValues: {
          [channelField]: random.pick(channels),
          [newsletterField]: random.chance(0.6),
        } as Record<string, string | boolean>,
        createdAt: created,
        updatedAt: random.between(created, now),
      };
    }),
  );
  // A likely duplicate for the review screen, and a contact with only a name.
  const original = at(contacts, 0);
  contacts.push(
    {
      ...original,
      id: randomUUID(),
      phone: '',
      title: '',
      directoryValues: {},
      createdAt: ago(1),
      updatedAt: ago(1),
    },
    {
      ...original,
      id: randomUUID(),
      companyId: null,
      firstName: 'Cher',
      lastName: '',
      email: '',
      phone: '',
      title: '',
      ownerMembershipId: null,
      directoryValues: {},
      createdAt: ago(2),
      updatedAt: ago(2),
    },
  );
  await tx.contact.createMany({ data: contacts });

  // Leads
  const statuses: [LeadStatus, number][] = [
    ['NEW', 22],
    ['ATTEMPTING', 10],
    ['CONNECTED', 8],
    ['QUALIFIED', 10],
    ['DISQUALIFIED', 12],
    ['CONVERTED', 18],
  ];
  const leads = statuses.flatMap(([status, count]) =>
    Array.from({ length: count }, (_, index) => {
      const created = random.between(
        ago(status === 'NEW' ? 12 : 120),
        ago(status === 'NEW' ? 0 : 5),
      );
      const updatedAt = random.between(created, now);
      const shared = {
        id: randomUUID(),
        organizationId,
        status,
        source: random.chance(0.92) ? random.pick(content.LEAD_SOURCES) : '',
        ownerMembershipId:
          status !== 'NEW' || random.chance(0.7) ? seller().id : null,
        directoryValues: { [budgetField]: random.chance(0.4) },
        createdAt: created,
        updatedAt,
        statusChangedAt: updatedAt,
        // Reasons follow position, so the random run stays the same. The first
        // disqualified lead returns to New in two weeks.
        ...(status === 'DISQUALIFIED' && {
          disqualifyReasonId:
            index === 0 ? reasonNamed('No response').id : at(reasons, index).id,
          disqualifyNote:
            index % 3 === 1 ? 'Asked us to check back later.' : '',
          reopenOn: index === 0 ? date(14) : null,
        }),
      };
      if (status === 'CONVERTED') {
        const contact = at(contacts, index * 4 + 1);
        const company = companies.find(({ id }) => id === contact.companyId);
        return {
          ...shared,
          firstName: contact.firstName,
          lastName: contact.lastName,
          email: contact.email,
          phone: contact.phone,
          title: contact.title,
          companyName: company?.name ?? '',
          convertedAt: updatedAt,
          convertedContactId: contact.id,
          convertedCompanyId: company?.id ?? null,
        };
      }
      const name = person();
      const companyName = random.pick(content.LEAD_COMPANIES);
      // Weaker leads have gaps, which gives lead scoring something to learn.
      const known = status === 'DISQUALIFIED' ? 0.4 : 0.85;
      return {
        ...shared,
        ...name,
        email: random.chance(known)
          ? `${mailbox(name.firstName, name.lastName)}@${host(companyName)}`
          : '',
        phone: random.chance(known) ? phone() : '',
        title: random.chance(known) ? random.pick(content.JOB_TITLES) : '',
        companyName: random.chance(known) ? companyName : '',
        convertedAt: null,
        convertedContactId: null,
        convertedCompanyId: null,
      };
    }),
  );
  await tx.lead.createMany({ data: leads });
  // Each lead's history: created as New, then moved to where it is now.
  await tx.leadStatusChange.createMany({
    data: leads.flatMap((lead) => {
      const actorMembershipId = lead.ownerMembershipId ?? owner.id;
      const actor = {
        actorMembershipId,
        actorName: names.get(actorMembershipId) ?? null,
      };
      const created = {
        organizationId,
        leadId: lead.id,
        fromStatus: null,
        toStatus: 'NEW' as const,
        cause: 'CREATED' as const,
        ...actor,
        createdAt: lead.createdAt,
      };
      if (lead.status === 'NEW') return [created];
      return [
        created,
        {
          organizationId,
          leadId: lead.id,
          fromStatus: 'NEW' as const,
          toStatus: lead.status,
          cause:
            lead.status === 'CONVERTED'
              ? ('CONVERSION' as const)
              : ('MEMBER' as const),
          ...actor,
          reasonId:
            'disqualifyReasonId' in lead ? lead.disqualifyReasonId : null,
          createdAt: lead.statusChangedAt,
        },
      ];
    }),
  });
  const withStatus = (status: LeadStatus) =>
    leads.filter((lead) => lead.status === status);
  const converted = withStatus('CONVERTED');
  const disqualified = withStatus('DISQUALIFIED');
  await tx.leadScore.createMany({
    data: [
      ...withStatus('ATTEMPTING'),
      ...withStatus('CONNECTED'),
      ...withStatus('QUALIFIED'),
    ].map((lead) => ({
      organizationId,
      leadId: lead.id,
      snapshot: leadScoreSnapshotSchema.parse({
        model: LEAD_SCORE_MODEL,
        ...estimateLeadScore(lead, converted, disqualified),
        leadRevision: 0,
        generatedAt: now.toISOString(),
        history: {
          converted: converted.length,
          disqualified: disqualified.length,
        },
      }),
    })),
  });

  // Pipelines and deals
  await createStarterPipeline(tx, organizationId);
  await tx.salesPipeline.create({
    data: {
      organizationId,
      name: 'Renewals',
      stages: {
        create: [
          { name: 'Upcoming', kind: 'OPEN', probability: 50, position: 0 },
          { name: 'In review', kind: 'OPEN', probability: 75, position: 1 },
          { name: 'Renewed', kind: 'WON', probability: 100, position: 2 },
          { name: 'Churned', kind: 'LOST', probability: 0, position: 3 },
        ],
      },
    },
  });
  const stages = await tx.salesStage.findMany({
    where: { organizationId },
    orderBy: [{ pipeline: { name: 'desc' } }, { position: 'asc' }],
  });
  const deal = (
    kind: 'OPEN' | 'WON' | 'LOST',
    created: Date,
    changes: {
      updatedAt: Date;
      closedAt: Date | null;
      expectedCloseDate: Date | null;
    },
  ) => {
    const stage = random.pick(stages.filter((entry) => entry.kind === kind));
    const company = random.pick(companies);
    const contact = contacts.find(({ companyId }) => companyId === company.id);
    const currency = random.chance(0.82)
      ? 'USD'
      : random.pick(['EUR', 'INR'] as const);
    const amount = random.integer(8, 110) * 500 * (currency === 'INR' ? 80 : 1);
    return {
      id: randomUUID(),
      organizationId,
      pipelineId: stage.pipelineId,
      stageId: stage.id,
      companyId: company.id,
      contactId: contact?.id ?? null,
      name: `${company.name.slice(0, 80)} ${random.pick(content.DEAL_NAMES)}`,
      amount: (kind === 'OPEN' && random.chance(0.06)
        ? null
        : amount.toFixed(2)) as string | null,
      currency,
      ownerMembershipId:
        kind !== 'OPEN' || random.chance(0.94) ? seller().id : null,
      directoryValues: {
        [dealTypeField]: random.pick(dealTypes),
        ...(random.chance(0.25) && {
          [competitorField]: random.pick(['Spreadsheets', 'In-house tool']),
        }),
      },
      createdAt: created,
      ...changes,
    };
  };
  const openDeals = Array.from({ length: 46 }, () => {
    const stale = random.chance(0.15);
    const updatedAt = random.between(ago(stale ? 40 : 12), ago(stale ? 16 : 0));
    return deal('OPEN', random.between(ago(110), updatedAt), {
      updatedAt,
      closedAt: null,
      expectedCloseDate: random.chance(0.06)
        ? null
        : date(
            random.chance(0.12)
              ? -random.integer(1, 15)
              : random.integer(1, 75),
          ),
    });
  });
  const closedDeals = [
    [9, 4],
    [8, 4],
    [8, 3],
    [6, 3],
    [6, 3],
    [5, 2],
  ].flatMap(([won = 0, lost = 0], monthsAgo) =>
    Array.from({ length: won + lost }, (_, index) => {
      const end = monthsAgo ? month(1 - monthsAgo).getTime() - 1 : Infinity;
      const closedAt = random.between(
        month(-monthsAgo),
        new Date(Math.min(end, now.getTime())),
      );
      const created = new Date(
        closedAt.getTime() - random.integer(10, 60) * DAY,
      );
      return deal(index < won ? 'WON' : 'LOST', created, {
        closedAt,
        updatedAt: closedAt,
        expectedCloseDate: new Date(closedAt.toISOString().slice(0, 10)),
      });
    }),
  );
  await tx.deal.createMany({ data: [...openDeals, ...closedDeals] });
  await tx.salesTarget.createMany({
    data: [
      ...[1, 0, -1, -2, -3, -4, -5].map((offset) => ({
        organizationId,
        month: month(offset),
        currency: 'USD',
        amount: 260_000 + offset * 15_000,
      })),
      { organizationId, month: month(0), currency: 'EUR', amount: 60_000 },
    ],
  });

  // Notes, tasks, tags and files
  const activities: Prisma.RecordActivityCreateManyInput[] = [];
  // Authors follow the record's owner, else a seller by position, so the
  // random run that shapes everything else stays the same.
  const author = (
    record: { ownerMembershipId?: string | null },
    index: number,
  ) => {
    const id = record.ownerMembershipId ?? at(sellers, index).id;
    return { authorMembershipId: id, authorName: names.get(id)! };
  };
  const addActivity = (
    key: ParentKey,
    record: { id: string; createdAt: Date; ownerMembershipId?: string | null },
    data: Pick<Prisma.RecordActivityCreateManyInput, 'kind' | 'title'> &
      Partial<Prisma.RecordActivityCreateManyInput>,
  ) => {
    const created = random.between(record.createdAt, now);
    const row: Prisma.RecordActivityCreateManyInput = {
      id: randomUUID(),
      organizationId,
      [key]: record.id,
      createdAt: created,
      updatedAt: created,
      ...author(record, activities.length),
      ...data,
    };
    activities.push({ ...row, occurredAt: row.createdAt! });
  };
  type Parent = {
    id: string;
    createdAt: Date;
    ownerMembershipId?: string | null;
  };
  const addNote = (key: ParentKey, record: Parent) => {
    const [title, body] = random.pick(content.NOTES);
    addActivity(key, record, { kind: 'NOTE', title, body });
  };
  const addTask = (
    key: ParentKey,
    record: Parent,
    assigneeMembershipId: string | null,
    dueDate: Date | null,
    completedAt: Date | null = null,
  ) =>
    addActivity(key, record, {
      kind: 'TASK',
      title: random.pick(content.TASKS),
      assigneeMembershipId,
      dueDate,
      completedAt,
      // Spread the open work over the board without changing the random run.
      ...(!completedAt && {
        stage: at(content.TASK_STAGES, activities.length),
        priority: at(content.TASK_PRIORITIES, activities.length),
      }),
      ...(completedAt && {
        createdAt: random.between(record.createdAt, completedAt),
        updatedAt: completedAt,
      }),
    });
  const groups: [ParentKey, Parent[]][] = [
    ['leadId', leads],
    ['contactId', contacts],
    ['companyId', companies],
    ['dealId', [...openDeals, ...closedDeals]],
  ];
  for (const [key, records] of groups)
    for (const record of records) {
      for (let count = random.integer(0, 2); count > 0; count--)
        addNote(key, record);
      if (random.chance(0.35))
        addActivity(key, record, {
          kind: 'TAG',
          title: random.pick(content.TAGS),
        });
      if (random.chance(0.3))
        addTask(
          key,
          record,
          seller().id,
          date(-random.integer(0, 20)),
          random.between(record.createdAt, now),
        );
      if (random.chance(0.12))
        addTask(
          key,
          record,
          random.pick(sellers).id,
          date(random.integer(1, 21)),
        );
    }
  // A full Home page for the owner: overdue, due today and coming up.
  const mine = openDeals.filter(
    ({ ownerMembershipId }) => ownerMembershipId === owner.id,
  );
  for (const [index, offset] of [-6, -3, -1, 0, 0, 0, 0, 1, 2, 4, 7].entries())
    addTask(
      index % 2 ? 'contactId' : 'dealId',
      index % 2 ? at(contacts, index * 5) : at(mine, index),
      owner.id,
      date(offset),
    );
  addTask('companyId', at(companies, 3), null, null);
  // One busy record shows a long timeline.
  const busy = at(mine, 0);
  for (let count = 0; count < 12; count++) addNote('dealId', busy);
  // Calls and meetings over the last two weeks, placed by position only.
  const parents: [ParentKey, Parent[]][] = [
    ['dealId', [busy, ...mine.slice(1), ...openDeals]],
    ['contactId', contacts],
    ['leadId', leads],
    ['companyId', companies],
  ];
  for (let index = 0; index < 36; index++) {
    const meeting = index % 3 === 2;
    const [key, records] = at(parents, index);
    const record = at(records, index * 7);
    const occurredAt = new Date(
      now.getTime() - (index % 14) * DAY - (1 + ((index * 5) % 9)) * HOUR,
    );
    const { outcome, title, body } = meeting
      ? pickLog(content.MEETING_OUTCOME_ORDER, content.MEETING_LOGS, index)
      : pickLog(content.CALL_OUTCOME_ORDER, content.CALL_LOGS, index);
    // Every fifth one was logged 40 minutes after it ended.
    const createdAt = new Date(
      occurredAt.getTime() + (index % 5 === 0 ? 40 * 60_000 : 0),
    );
    const spoke = outcome === 'CONNECTED' || outcome === 'HELD';
    activities.push({
      id: randomUUID(),
      organizationId,
      [key]: record.id,
      ...author(record, index),
      kind: meeting ? 'MEETING' : 'CALL',
      title,
      body,
      outcome,
      direction: meeting ? null : index % 4 === 3 ? 'INBOUND' : 'OUTBOUND',
      durationMinutes: meeting
        ? spoke
          ? at([30, 45, 60], index)
          : null
        : spoke
          ? 4 + ((index * 7) % 35)
          : outcome === 'LEFT_VOICEMAIL'
            ? 1
            : null,
      occurredAt,
      createdAt,
      updatedAt: createdAt,
    });
  }
  await tx.recordActivity.createMany({ data: activities });
  // First touch, as the migration computes it for existing leads.
  await tx.$executeRaw`
    UPDATE "Lead" AS lead
    SET "firstTouchAt" = GREATEST(lead."createdAt", touch."first")
    FROM (
      SELECT "leadId", MIN("occurredAt") AS "first"
      FROM "RecordActivity"
      WHERE "organizationId" = ${organizationId}::uuid AND "leadId" IS NOT NULL
        AND "kind" IN ('CALL', 'MEETING') AND "source" = 'MEMBER'
      GROUP BY "leadId"
    ) AS touch
    WHERE lead."organizationId" = ${organizationId}::uuid
      AND lead."id" = touch."leadId"`;
  for (const [index, [title, text]] of content.FILES.entries()) {
    const bytes = new TextEncoder().encode(text);
    await tx.recordActivity.create({
      data: {
        organizationId,
        ...(index % 2
          ? { companyId: at(companies, index).id }
          : { dealId: busy.id }),
        kind: 'FILE',
        title,
        ...author(index % 2 ? at(companies, index) : busy, index),
        createdAt: ago(index + 1),
        occurredAt: ago(index + 1),
        file: { create: { size: bytes.length, content: bytes } },
      },
    });
  }

  // Meetings, email templates and sent history
  const meeting = (offset: number, hour: number, index: number) => {
    const startsAt = clock(offset, hour);
    const endsAt = new Date(startsAt.getTime() + (index % 3 ? 0.5 : 1) * HOUR);
    const contact = at(contacts, index * 3);
    const recap = endsAt < now && index % 2 === 0;
    const person = [contact.firstName, contact.lastName].join(' ').trim();
    return {
      organizationId,
      contactId: index % 7 === 6 ? null : contact.id,
      title:
        index % 7 === 6
          ? 'Weekly forecast review'
          : `${at(content.MEETING_TITLES, index)} with ${person}`,
      description: 'Review open questions and agree on next steps.',
      startsAt,
      endsAt,
      cancelledAt: offset > 0 && index % 8 === 5 ? ago(0.5) : null,
      createdAt: new Date(
        Math.min(startsAt.getTime() - 5 * DAY, now.getTime()),
      ),
      ...(recap && {
        revision: 1,
        recap: meetingRecapSchema.parse({
          ...content.RECAP,
          revision: 1,
          draftId: randomUUID(),
          savedAt: new Date(
            Math.min(endsAt.getTime() + HOUR, now.getTime()),
          ).toISOString(),
        }),
      }),
    };
  };
  const schedule: [day: number, hour: number][] = [
    ...[-21, -17, -14, -10, -8, -6, -5, -3, -2, -1].map(
      (offset, index): [number, number] => [offset, 10 + (index % 6)],
    ),
    [0, 9.5],
    [0, 11],
    [0, 14],
    [0, 16.5],
    ...[1, 2, 2, 4, 6, 7, 9, 13].map((offset, index): [number, number] => [
      offset,
      10 + (index % 6),
    ]),
  ];
  for (const [index, [offset, hour]] of schedule.entries())
    await tx.calendarMeeting.create({ data: meeting(offset, hour, index) });

  const templates: { id: string }[] = [];
  for (const template of content.EMAIL_TEMPLATES)
    templates.push(
      await tx.emailTemplate.create({ data: { organizationId, ...template } }),
    );
  // History only: without a payload the mail worker never picks these up.
  const emails = Array.from({ length: 18 }, (_, index) => {
    const failed = index % 9 === 4;
    const created = ago(index * 1.4 + 0.2);
    return {
      id: randomUUID(),
      organizationId,
      userId: owner.userId,
      kind: 'crm-contact',
      crmContactId: at(contacts, index * 2).id,
      crmTemplateId: at(templates, index).id,
      crmMembershipId: owner.id,
      crmRequestKey: randomUUID(),
      payload: null,
      attempts: failed ? 5 : 1,
      sentAt: failed ? null : created,
      failedAt: failed ? created : null,
      createdAt: created,
    };
  });
  await tx.mailDelivery.createMany({ data: emails });
  // Billing counts monthly email usage from these events.
  for (const email of emails)
    await audit(
      'integration.email_queued',
      email.id,
      'Contact email',
      email.createdAt,
      owner,
    );

  // Workflows with run history
  const manager = at(members, 2);
  const workflows: (WorkflowInput & { enabled: boolean })[] = [
    {
      name: 'Greet new leads',
      enabled: true,
      definition: {
        trigger: { kind: 'LEAD_CREATED', status: null },
        actions: [
          { kind: 'CREATE_TASK', title: 'Send an introduction', dueInDays: 1 },
        ],
        requireApproval: false,
        delayMinutes: 0,
      },
    },
    {
      name: 'Hand qualified leads to sales',
      enabled: true,
      definition: {
        trigger: { kind: 'LEAD_STATUS_CHANGED', status: 'QUALIFIED' },
        actions: [
          { kind: 'ASSIGN_LEAD', membershipId: manager.id },
          { kind: 'CREATE_TASK', title: 'Book a discovery call', dueInDays: 2 },
        ],
        requireApproval: true,
        delayMinutes: 0,
      },
    },
    {
      name: 'Start onboarding after a win',
      enabled: true,
      definition: {
        trigger: { kind: 'DEAL_MOVED', stageKind: 'WON' },
        actions: [
          { kind: 'CREATE_TASK', title: 'Schedule the kickoff', dueInDays: 3 },
        ],
        requireApproval: false,
        delayMinutes: 60,
      },
    },
    {
      name: 'Review lost deals',
      enabled: false,
      definition: {
        trigger: { kind: 'DEAL_MOVED', stageKind: 'LOST' },
        actions: [
          { kind: 'CREATE_TASK', title: 'Record why we lost', dueInDays: 5 },
        ],
        requireApproval: false,
        delayMinutes: 0,
      },
    },
  ];
  const runSources = [
    withStatus('NEW'),
    withStatus('QUALIFIED'),
    closedDeals,
    [],
  ];
  for (const [index, workflow] of workflows.entries()) {
    const definition = workflowDefinitionSchema.parse(workflow.definition);
    const { id: workflowId } = await tx.workflow.create({
      data: {
        organizationId,
        name: workflow.name,
        trigger: definition.trigger.kind,
        definition,
        enabled: workflow.enabled,
        activatedByUser: workflow.enabled ? owner.userId : null,
        activatedByMembership: workflow.enabled ? owner.id : null,
      },
    });
    await audit('workflow.created', workflowId, 'Workflow', ago(60), owner);
    await tx.workflowRun.createMany({
      data: at(runSources, index)
        .slice(0, 9)
        .map((record, run) => {
          const waiting = definition.requireApproval && run < 3;
          const failed = !waiting && run === 4;
          const created = ago(run * 1.7 + 0.1);
          return {
            organizationId,
            workflowId,
            workflowRevision: 0,
            sourceKey: `${definition.trigger.kind}:${record.id}:0`,
            recordKind:
              definition.trigger.kind === 'DEAL_MOVED' ? 'deal' : 'lead',
            recordId: record.id,
            // Never QUEUED: the running worker would execute those.
            status: waiting
              ? ('AWAITING_APPROVAL' as const)
              : failed
                ? ('FAILED' as const)
                : ('SUCCEEDED' as const),
            error: failed ? 'ACCESS_CHANGED' : null,
            attempts: waiting ? 0 : 1,
            availableAt: created,
            createdAt: created,
            approvedAt: definition.requireApproval && !waiting ? created : null,
            finishedAt: waiting ? null : created,
          };
        }),
    });
  }

  // Saved views and reports
  await tx.directorySavedView.createMany({
    data: (
      [
        [
          'company',
          'Enterprise accounts',
          { fieldId: tierField, fieldValue: 'Enterprise' },
        ],
        ['contact', 'My contacts', { owner: 'mine', sort: 'name' }],
        ['lead', 'Unassigned leads', { owner: 'unassigned' }],
        ['deal', 'Priority deals', { tag: 'Priority' }],
      ] as const
    ).map(([kind, name, filters]) => ({
      organizationId,
      membershipId: owner.id,
      kind,
      name,
      filters: directoryFiltersSchema.parse(filters),
    })),
  });
  const reports: ReportInput[] = [
    {
      name: 'Where leads come from',
      kind: 'LEAD_SOURCE',
      days: 90,
      pinned: true,
      schedule: 'WEEKLY',
    },
    {
      name: 'Lead conversion this month',
      kind: 'LEAD_CONVERSION',
      days: 30,
      pinned: true,
      schedule: 'DAILY',
    },
    {
      name: 'Wins and losses by team',
      kind: 'TEAM_DEALS',
      days: 90,
      pinned: true,
      schedule: 'NONE',
    },
    {
      name: 'Weekly activity',
      kind: 'ACTIVITY',
      days: 7,
      pinned: false,
      schedule: 'NONE',
    },
  ];
  const context = {
    organizationId,
    userId: owner.userId,
    membershipId: owner.id,
  };
  for (const report of reports) {
    const scheduled = report.schedule !== 'NONE';
    const { id } = await tx.savedReport.create({
      data: {
        ...report,
        organizationId,
        createdByUserId: owner.userId,
        createdByMemberId: owner.id,
        nextRunAt: nextReportAt(report.schedule, now),
        ...(scheduled && {
          lastRunAt: now,
          snapshot: await computeReport(tx, context, report, now),
        }),
      },
    });
    await audit('report.saved', id, 'Saved report', ago(20), owner);
  }

  // Audit history for a share of the records
  for (const company of companies.slice(0, 15))
    await audit(
      'company.created',
      company.id,
      'Company record',
      company.createdAt,
    );
  for (const contact of contacts.slice(0, 20))
    await audit(
      'contact.created',
      contact.id,
      'Contact record',
      contact.createdAt,
    );
  for (const lead of leads.slice(0, 25))
    await audit('lead.created', lead.id, 'Lead record', lead.createdAt);
  for (const lead of converted)
    await audit('lead.converted', lead.id, 'Lead record', lead.updatedAt);
  for (const entry of openDeals.slice(0, 25))
    await audit('deal.created', entry.id, 'Deal record', entry.createdAt);
  for (const entry of closedDeals.slice(0, 25))
    await audit('deal.moved', entry.id, 'Deal record', entry.closedAt ?? now);

  return {
    organizationId,
    counts: {
      members: members.length,
      companies: companies.length,
      contacts: contacts.length,
      leads: leads.length,
      deals: openDeals.length + closedDeals.length,
      activities: activities.length + content.FILES.length,
      meetings: schedule.length,
      workflows: workflows.length,
      reports: reports.length,
    },
  };
}

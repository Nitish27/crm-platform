import { createHmac } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  renderEmailTemplate,
  type EmailMessage,
  type EmailTemplateInput,
  type IntegrationsOverview,
  type MeetingInput,
  type MeetingUpdate,
  type MeetingView,
  type QueueEmail,
  type QueueDraftEmail,
} from '@crm/contracts';
import { z } from 'zod';
import { writeAudit } from '../audit/audit-writer.js';
import {
  AuthorizationService,
  roleAuthority,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { MeetingIntelligenceService } from './meeting-intelligence.service.js';
import { SafeProblem } from '../common/safe-problem.js';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import {
  EMAIL_DRAFT_PROVIDER,
  type EmailDraftProvider,
} from './email-draft-provider.js';
import { requireRevision } from '../crm/crm-records.js';
import type {
  CalendarMeeting,
  EmailTemplate,
  MailDelivery,
  Prisma,
} from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { MailService } from '../mail/mail.service.js';
import { reserveResource } from '../billing/entitlements.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

const templateView = ({
  id,
  name,
  body,
  subject,
  revision,
}: EmailTemplate) => ({ id, name, body, subject, revision });
const meetingView = (row: CalendarMeeting): MeetingView => ({
  id: row.id,
  title: row.title,
  description: row.description,
  contactId: row.contactId,
  revision: row.revision,
  startsAt: row.startsAt.toISOString(),
  endsAt: row.endsAt.toISOString(),
  cancelledAt: row.cancelledAt?.toISOString() ?? null,
});
function messageView(row: MailDelivery): EmailMessage {
  return {
    id: row.id,
    contactId: row.crmContactId!,
    templateId: row.crmTemplateId,
    createdAt: row.createdAt.toISOString(),
    status: row.sentAt
      ? 'SENT'
      : row.attempts >= 5 || !row.payload
        ? 'FAILED'
        : 'QUEUED',
  };
}
async function checkContact(
  db: Prisma.TransactionClient,
  organizationId: string,
  id: string | null,
) {
  if (!id) return;
  if (
    !(await db.contact.findUnique({
      where: { organizationId_id: { organizationId, id } },
      select: { id: true },
    }))
  )
    throw new NotFoundException();
}
const conflict = (message: string) =>
  new SafeProblem('CRM_RECORD_CONFLICT', 409, message);

@Injectable()
export class IntegrationsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(MeetingIntelligenceService)
    private readonly meetingIntelligence: MeetingIntelligenceService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(EMAIL_DRAFT_PROVIDER) private readonly drafting: EmailDraftProvider,
  ) {}

  async overview(context: TenantContext): Promise<IntegrationsOverview> {
    const actor = await this.authorization.require(
      context,
      'integrations.read',
    );
    const { permissions } = roleAuthority(actor.role);
    const organization = scopedOrganization(context, 'integrations.read');
    const contacts = {
      organization: scopedOrganization(context, 'contacts.read'),
    };
    const { organizationId } = context;
    const db = this.database.client;
    const [templates, meetings, messages, deliveries] = await Promise.all([
      db.emailTemplate.findMany({
        where: { organizationId, organization },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: 50,
      }),
      db.calendarMeeting.findMany({
        where: {
          organizationId,
          organization,
          OR: [{ contactId: null }, { contact: contacts }],
        },
        orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
        take: 50,
      }),
      db.mailDelivery.findMany({
        where: {
          organizationId,
          kind: 'crm-contact',
          crmContact: { AND: [contacts, { organization }] },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 30,
      }),
      permissions.includes('webhooks.use') &&
      permissions.includes('workflows.read')
        ? db.webhookDelivery.findMany({
            where: {
              organizationId,
              run: {
                workflow: {
                  AND: [
                    { organization },
                    {
                      organization: scopedOrganization(context, 'webhooks.use'),
                    },
                    {
                      organization: scopedOrganization(
                        context,
                        'workflows.read',
                      ),
                    },
                  ],
                },
              },
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 30,
            select: {
              id: true,
              targetKey: true,
              status: true,
              attempts: true,
              createdAt: true,
              run: { select: { workflowId: true } },
            },
          })
        : [],
    ]);
    return {
      aiEmailAvailable:
        permissions.includes('integrations.manage') &&
        permissions.includes('contacts.read') &&
        this.drafting.available(organizationId),
      templates: templates.map(templateView),
      meetings: meetings.map((meeting) => ({
        ...meetingView(meeting),
        hasRecap:
          permissions.includes('contacts.read') && Boolean(meeting.recap),
        canDraftRecap:
          permissions.includes('integrations.manage') &&
          permissions.includes('contacts.read') &&
          this.meetingIntelligence.canDraft(meeting),
      })),
      messages: messages.map(messageView),
      deliveries: deliveries.map(({ run, createdAt, status, ...row }) => ({
        ...row,
        workflowId: run.workflowId,
        status: status as IntegrationsOverview['deliveries'][number]['status'],
        createdAt: createdAt.toISOString(),
      })),
    };
  }

  template(
    scope: CollaborationScope,
    input: EmailTemplateInput,
    edit?: { id: string; revision: number },
  ) {
    return this.transactions.run(scope, 'integrations.manage', async (db) => {
      const { organizationId, userId } = scope.tenant;
      const where = edit
        ? { organizationId_id: { organizationId, id: edit.id } }
        : null;
      if (edit && where) {
        const row = await db.emailTemplate.findUnique({ where });
        if (!row) throw new NotFoundException();
        requireRevision(row, edit.revision);
      } else if (
        (await db.emailTemplate.count({ where: { organizationId } })) >= 50
      ) {
        throw conflict('This workspace already has 50 templates.');
      }
      const result = where
        ? await db.emailTemplate.update({
            where,
            data: { ...input, revision: { increment: 1 } },
          })
        : await db.emailTemplate.create({ data: { ...input, organizationId } });
      await writeAudit(db, {
        organizationId,
        actorUserId: userId,
        action: 'integration.template_saved',
        resourceId: result.id,
        resourceLabel: 'Email template',
      });
      return { template: templateView(result) };
    });
  }

  queue(scope: CollaborationScope, input: QueueEmail | QueueDraftEmail) {
    return this.transactions.run(scope, 'integrations.manage', async (db) => {
      await this.authorization.require(scope.tenant, 'contacts.read', db);
      const { organizationId, userId, membershipId } = scope.tenant;
      const templateId = 'templateId' in input ? input.templateId : null;
      const draftHash =
        'subject' in input
          ? createHmac('sha256', Buffer.from(this.config.AUTH_SECRET, 'hex'))
              .update('crm:reviewed-email:v1\0')
              .update(
                JSON.stringify([
                  organizationId,
                  userId,
                  input.contactId,
                  input.contactRevision,
                  input.subject,
                  input.body,
                ]),
              )
              .digest('hex')
          : null;
      const prior = await db.mailDelivery.findUnique({
        where: {
          organizationId_userId_crmRequestKey: {
            organizationId,
            userId,
            crmRequestKey: input.requestKey,
          },
        },
      });
      if (prior) {
        if (
          prior.crmContactId !== input.contactId ||
          prior.crmTemplateId !== templateId ||
          prior.crmDraftHash !== draftHash
        )
          throw conflict(
            'This send request was already used for another email.',
          );
        return { message: messageView(prior) };
      }
      const contact = await db.contact.findUnique({
        where: { organizationId_id: { organizationId, id: input.contactId } },
        select: {
          firstName: true,
          lastName: true,
          email: true,
          revision: true,
          organization: { select: { name: true } },
        },
      });
      if (!contact) throw new NotFoundException();
      requireRevision(contact, input.contactRevision);
      if (!z.email().safeParse(contact.email).success)
        throw conflict('Add a valid email address to the contact.');
      const { subject, body } = await this.emailContent(
        db,
        organizationId,
        contact,
        input,
      );
      if (
        !subject ||
        subject.length > 200 ||
        /\p{Cc}/u.test(subject) ||
        !body ||
        body.length > 12000
      )
        throw conflict(
          'The rendered email subject or body is empty or too long.',
        );
      await reserveResource(db, organizationId, 'monthlyEmails');
      const recent = await db.auditLog.count({
        where: {
          organizationId,
          action: 'integration.email_queued',
          createdAt: { gte: new Date(Date.now() - 60 * 60_000) },
        },
      });
      if (recent >= 100)
        throw new SafeProblem(
          'RATE_LIMITED',
          429,
          'The workspace email limit was reached. Try again later.',
        );
      const row = await this.mail.queueContact(
        db,
        {
          organizationId,
          userId,
          crmMembershipId: membershipId,
          crmContactId: input.contactId,
          crmTemplateId: templateId,
          crmDraftHash: draftHash,
          crmRequestKey: input.requestKey,
        },
        { to: contact.email, subject, text: body },
      );
      await writeAudit(db, {
        organizationId,
        actorUserId: userId,
        action: 'integration.email_queued',
        resourceId: row.id,
        resourceLabel: 'Contact email',
      });
      return { message: messageView(row) };
    });
  }

  private async emailContent(
    db: Prisma.TransactionClient,
    organizationId: string,
    contact: {
      firstName: string;
      lastName: string;
      organization: { name: string };
    },
    input: QueueEmail | QueueDraftEmail,
  ) {
    if ('subject' in input) return { subject: input.subject, body: input.body };
    const template = await db.emailTemplate.findUnique({
      where: { organizationId_id: { organizationId, id: input.templateId } },
    });
    if (!template) throw new NotFoundException();
    requireRevision(template, input.templateRevision);
    const values = {
      firstName: contact.firstName,
      lastName: contact.lastName,
      workspace: contact.organization.name,
    };
    return {
      subject: renderEmailTemplate(template.subject, values).trim(),
      body: renderEmailTemplate(template.body, values).trim(),
    };
  }

  saveMeeting(
    scope: CollaborationScope,
    input: MeetingInput | MeetingUpdate,
    id?: string,
  ) {
    return this.transactions.run(scope, 'integrations.manage', async (db) => {
      const { organizationId, userId } = scope.tenant;
      const where = id ? { organizationId_id: { organizationId, id } } : null;
      const current = where
        ? await db.calendarMeeting.findUnique({ where })
        : null;
      if (where && !current) throw new NotFoundException();
      if (current?.contactId || input.contactId)
        await this.authorization.require(scope.tenant, 'contacts.read', db);
      await checkContact(db, organizationId, input.contactId);
      if (current && 'revision' in input)
        requireRevision(current, input.revision);
      if (current?.cancelledAt) throw conflict('This meeting was cancelled.');
      const { contactId, title, description } = input;
      const data = {
        organizationId,
        contactId,
        title,
        description,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
      };
      const row = where
        ? await db.calendarMeeting.update({
            where,
            data: { ...data, revision: { increment: 1 } },
          })
        : await db.calendarMeeting.create({ data });
      await writeAudit(db, {
        organizationId,
        actorUserId: userId,
        action: 'integration.meeting_saved',
        resourceId: row.id,
        resourceLabel: 'Calendar meeting',
      });
      return { meeting: meetingView(row) };
    });
  }

  cancelMeeting(scope: CollaborationScope, id: string, revision: number) {
    return this.transactions.run(scope, 'integrations.manage', async (db) => {
      const { organizationId, userId } = scope.tenant;
      const where = { organizationId_id: { organizationId, id } };
      const current = await db.calendarMeeting.findUnique({ where });
      if (!current) throw new NotFoundException();
      if (current.contactId)
        await this.authorization.require(scope.tenant, 'contacts.read', db);
      requireRevision(current, revision);
      if (current.cancelledAt) return { meeting: meetingView(current) };
      const row = await db.calendarMeeting.update({
        where,
        data: { cancelledAt: new Date(), revision: { increment: 1 } },
      });
      await writeAudit(db, {
        organizationId,
        actorUserId: userId,
        action: 'integration.meeting_cancelled',
        resourceId: id,
        resourceLabel: 'Calendar meeting',
      });
      return { meeting: meetingView(row) };
    });
  }

  async getMeeting(context: TenantContext, id: string) {
    await this.authorization.require(context, 'integrations.read');
    const row = await this.database.client.calendarMeeting.findFirst({
      where: {
        organizationId: context.organizationId,
        id,
        organization: scopedOrganization(context, 'integrations.read'),
        OR: [
          { contactId: null },
          {
            contact: {
              organization: scopedOrganization(context, 'contacts.read'),
            },
          },
        ],
      },
    });
    if (!row) throw new NotFoundException();
    return row;
  }
}

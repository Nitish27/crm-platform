import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { emailDraftTextSchema, type AiEmailDraftInput } from '@crm/contracts';
import { z } from 'zod';
import { writeAudit } from '../audit/audit-writer.js';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { monthStart } from '../billing/entitlements.js';
import { SafeProblem } from '../common/safe-problem.js';
import { requireRevision } from '../crm/crm-records.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  aiEmailUnavailable,
  EMAIL_DRAFT_PROVIDER,
  generationFailed,
  type EmailDraftProvider,
} from './email-draft-provider.js';

const HOURLY_LIMIT = 20;
const MONTHLY_LIMIT = 200;

@Injectable()
export class AiEmailService {
  constructor(
    @Inject(EMAIL_DRAFT_PROVIDER) private readonly provider: EmailDraftProvider,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  available(organizationId: string) {
    return this.provider.available(organizationId);
  }

  async draft(scope: CollaborationScope, input: AiEmailDraftInput) {
    const { organizationId, userId } = scope.tenant;
    await this.transactions.run(scope, 'integrations.manage', async (db) => {
      await this.recipient(db, scope, input);
      const now = new Date();
      const where = {
        organizationId,
        action: 'integration.ai_email_requested',
      };
      const recent = await db.auditLog.count({
        where: {
          ...where,
          createdAt: { gte: new Date(now.getTime() - 3_600_000) },
        },
      });
      const monthly = await db.auditLog.count({
        where: { ...where, createdAt: { gte: monthStart(now) } },
      });
      if (recent >= HOURLY_LIMIT || monthly >= MONTHLY_LIMIT)
        throw new SafeProblem(
          'RATE_LIMITED',
          429,
          'The workspace has reached its AI drafting limit.',
        );
      await writeAudit(db, {
        organizationId,
        actorUserId: userId,
        action: 'integration.ai_email_requested',
        resourceId: input.contactId,
        resourceLabel: 'AI email draft',
      });
    });

    const { purpose, tone, brief } = input;
    const draft = await this.provider.draft({ purpose, tone, brief });
    return this.transactions.run(scope, 'integrations.manage', async (db) => {
      const contact = await this.recipient(db, scope, input);
      const name = contact.firstName
        .replace(/\p{Cc}/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const message = emailDraftTextSchema.safeParse({
        subject: draft.subject,
        body: `Hi ${name},\n\n${draft.body}`,
      });
      if (!message.success) throw generationFailed();
      return { draft: message.data };
    });
  }

  private async recipient(
    db: Prisma.TransactionClient,
    scope: CollaborationScope,
    input: AiEmailDraftInput,
  ) {
    await this.authorization.require(scope.tenant, 'contacts.read', db);
    const { organizationId } = scope.tenant;
    if (!this.available(organizationId)) throw aiEmailUnavailable();
    const contact = await db.contact.findUnique({
      where: { organizationId_id: { organizationId, id: input.contactId } },
      select: { email: true, firstName: true, revision: true },
    });
    if (!contact) throw new NotFoundException();
    requireRevision(contact, input.contactRevision);
    if (!z.email().safeParse(contact.email).success)
      throw new SafeProblem(
        'CRM_RECORD_CONFLICT',
        409,
        'Add a valid email address to the contact.',
      );
    return contact;
  }
}

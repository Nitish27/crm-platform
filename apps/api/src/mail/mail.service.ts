import {
  Inject,
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import nodemailer from 'nodemailer';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import {
  openWorkspace,
  workspaceCanRun,
} from '../organizations/workspace-state.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { decryptMail, encryptMail, type MailPayload } from './mail-crypto.js';
import { validInvitationDelivery } from './invitation-mail.js';
import { validContactDelivery } from './contact-mail.js';

@Injectable()
export class MailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MailService.name);
  private readonly transport;
  private timer: ReturnType<typeof setInterval> | undefined;
  private processing: Promise<void> | undefined;
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {
    this.transport = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_PORT === 465,
      requireTLS: config.NODE_ENV === 'production',
      ...(config.SMTP_USER && config.SMTP_PASSWORD
        ? { auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD } }
        : {}),
      connectionTimeout: 3000,
      greetingTimeout: 3000,
      socketTimeout: 5000,
      disableFileAccess: true,
      disableUrlAccess: true,
      logger: false,
      debug: false,
    });
  }
  queue(
    tx: Prisma.TransactionClient,
    userId: string,
    kind: string,
    payload: MailPayload,
    invitationScope?: {
      organizationId: string;
      invitationId: string;
      invitationTokenHash: string;
    },
  ) {
    return tx.mailDelivery.create({
      data: {
        userId,
        kind,
        payload: encryptMail(this.config.AUTH_SECRET, payload),
        ...invitationScope,
      },
    });
  }
  queueContact(
    tx: Prisma.TransactionClient,
    data: {
      organizationId: string;
      userId: string;
      crmMembershipId: string;
      crmContactId: string;
      crmTemplateId: string | null;
      crmDraftHash: string | null;
      crmRequestKey: string;
    },
    payload: MailPayload,
  ) {
    return tx.mailDelivery.create({
      data: {
        ...data,
        kind: 'crm-contact',
        payload: encryptMail(this.config.AUTH_SECRET, payload),
      },
    });
  }
  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.flush();
    }, 1000);
    this.timer.unref();
  }
  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.processing;
    this.transport.close();
  }
  async flush(): Promise<void> {
    if (this.processing) return this.processing;
    this.processing = this.deliver().catch(() => {
      this.logger.warn('Email queue is temporarily unavailable');
    });
    try {
      await this.processing;
    } finally {
      this.processing = undefined;
    }
  }
  private async deliver(): Promise<void> {
    const now = new Date();
    const allowedWorkspace = {
      OR: [
        { organizationId: null },
        { invitation: { organization: openWorkspace } },
        { crmContact: { organization: openWorkspace } },
      ],
    };
    await this.database.client.mailDelivery.updateMany({
      where: {
        ...allowedWorkspace,
        kind: 'crm-contact',
        sentAt: null,
        payload: { not: null },
        attempts: { gte: 5 },
        nextAttemptAt: { lte: now },
      },
      data: { payload: null, failedAt: now },
    });
    const jobs = await this.database.client.mailDelivery.findMany({
      where: {
        ...allowedWorkspace,
        sentAt: null,
        payload: { not: null },
        attempts: { lt: 5 },
        nextAttemptAt: { lte: now },
      },
      orderBy: { createdAt: 'asc' },
      take: 10,
    });
    for (const job of jobs) {
      const claim = await this.database.client.mailDelivery.updateMany({
        where: {
          ...allowedWorkspace,
          id: job.id,
          sentAt: null,
          attempts: job.attempts,
          nextAttemptAt: { lte: now },
        },
        data: {
          attempts: { increment: 1 },
          nextAttemptAt: new Date(Date.now() + 45000),
        },
      });
      if (!claim.count || !job.payload) continue;
      try {
        const contact = job.kind === 'crm-contact';
        const payload = contact
          ? decryptMail(this.config.AUTH_SECRET, job.payload)
          : null;
        const eligible = payload
          ? await validContactDelivery(this.database.client, job, payload.to)
          : await validInvitationDelivery(this.database.client, job);
        if (
          job.organizationId &&
          !(await workspaceCanRun(
            this.database.client,
            job.organizationId,
            openWorkspace,
          ))
        ) {
          await this.database.client.mailDelivery.updateMany({
            where: { id: job.id, sentAt: null, attempts: job.attempts + 1 },
            data: { attempts: job.attempts, nextAttemptAt: job.nextAttemptAt },
          });
          continue;
        }
        if (!eligible) {
          await this.database.client.mailDelivery.updateMany({
            where: { id: job.id, attempts: job.attempts + 1 },
            data: { payload: null, failedAt: new Date(), attempts: 5 },
          });
          continue;
        }
        const result = await this.transport.sendMail({
          from: this.config.SMTP_FROM,
          ...(contact && {
            messageId: `<crm-${job.id}@${this.config.SMTP_FROM.split('@').at(-1)}>`,
          }),
          ...(payload ?? decryptMail(this.config.AUTH_SECRET, job.payload)),
        });
        if (result.accepted.length !== 1)
          throw new Error('SMTP did not accept delivery');
        await this.database.client.mailDelivery.updateMany({
          where: { id: job.id, attempts: job.attempts + 1 },
          data: { payload: null, sentAt: new Date(), failedAt: null },
        });
      } catch {
        await this.database.client.mailDelivery.updateMany({
          where: { id: job.id, attempts: job.attempts + 1 },
          data: {
            failedAt: new Date(),
            ...(job.kind === 'crm-contact' && job.attempts + 1 >= 5
              ? { payload: null }
              : {}),
            nextAttemptAt: new Date(
              Date.now() + Math.min(60000, 2000 * 2 ** job.attempts),
            ),
          },
        });
        this.logger.warn(
          'Email delivery delayed; retry status is stored in the queue',
        );
      }
    }
  }
}

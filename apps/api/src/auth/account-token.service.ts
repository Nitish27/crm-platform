import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import type { Prisma } from '../generated/prisma/client.js';
import { MailService } from '../mail/mail.service.js';
import { generateToken, hashToken } from './auth-crypto.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { lockAccount } from './auth-transactions.js';
import { AuthError } from './auth-error.js';
import { hashPassword } from './password.js';
import { writeAudit } from '../audit/audit-writer.js';

export type AccountTokenKind = 'verify' | 'reset';
@Injectable()
export class AccountTokenService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}
  async requestLink(email: string, kind: AccountTokenKind): Promise<void> {
    const user = await this.database.client.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (!user) return;
    await this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, user.id);
      const current = await tx.user.findUnique({
        where: { id: user.id },
        select: { id: true, email: true, emailVerifiedAt: true },
      });
      if (!current || (kind === 'verify' && current.emailVerifiedAt)) return;
      await this.issue(tx, current, kind);
    });
  }

  async reset(token: string, password: string): Promise<void> {
    const record = await this.database.client.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!record) throw new AuthError('INVALID_LINK');
    const passwordHash = await hashPassword(password);
    await this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, record.userId);
      const now = new Date();
      const used = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (!used.count) throw new AuthError('INVALID_LINK');
      const user = await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      });
      await tx.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: now },
      });
      const revoked = await tx.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.mailDelivery.deleteMany({
        where: { userId: record.userId, kind: 'reset', sentAt: null },
      });
      await this.mail.queue(tx, user.id, 'password-changed', {
        to: user.email,
        subject: 'Your CRM Platform password changed',
        text: 'Your password was changed and all existing sessions were signed out. If you did not make this change, request a new password reset immediately. Sign in again with your new password.',
      });
      await writeAudit(tx, {
        accountUserId: user.id,
        actorUserId: user.id,
        action: 'account.password_reset',
        resourceId: user.id,
        resourceLabel: 'Account security',
        metadata: { count: revoked.count },
      });
    });
  }
  async confirm(token: string): Promise<void> {
    const record = await this.database.client.emailVerificationToken.findUnique(
      { where: { tokenHash: hashToken(token) } },
    );
    if (!record) throw new AuthError('INVALID_LINK');
    await this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, record.userId);
      const now = new Date();
      const used = await tx.emailVerificationToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (!used.count) throw new AuthError('INVALID_LINK');
      const verified = await tx.user.updateMany({
        where: { id: record.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: now },
      });
      await tx.emailVerificationToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: now },
      });
      await tx.mailDelivery.deleteMany({
        where: { userId: record.userId, kind: 'verify', sentAt: null },
      });
      if (verified.count)
        await writeAudit(tx, {
          accountUserId: record.userId,
          actorUserId: record.userId,
          action: 'account.email_verified',
          resourceId: record.userId,
          resourceLabel: 'Account verification',
        });
    });
  }
  async issue(
    tx: Prisma.TransactionClient,
    user: { id: string; email: string },
    kind: AccountTokenKind,
  ): Promise<void> {
    const token = generateToken();
    const now = new Date();
    const data = {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(
        now.getTime() + (kind === 'verify' ? 24 * 60 : 30) * 60000,
      ),
    };
    if (kind === 'verify') {
      await tx.emailVerificationToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });
      await tx.emailVerificationToken.create({ data });
    } else {
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });
      await tx.passwordResetToken.create({ data });
    }
    await tx.mailDelivery.deleteMany({
      where: { userId: user.id, kind, sentAt: null },
    });
    const link = new URL(
      kind === 'verify' ? '/verify-email' : '/reset-password',
      this.config.WEB_ORIGIN,
    );
    link.hash = `token=${token}`;
    await this.mail.queue(tx, user.id, kind, {
      to: user.email,
      subject:
        kind === 'verify'
          ? 'Verify your CRM Platform email'
          : 'Reset your CRM Platform password',
      text:
        kind === 'verify'
          ? `Confirm your email address to finish creating your account:\n\n${link.href}\n\nThis link expires in 24 hours. If you did not request this, you can ignore this email.`
          : `Choose a new password for your account:\n\n${link.href}\n\nThis link expires in 30 minutes. If you did not request this, you can ignore this email. Your password has not changed.`,
    });
  }
}

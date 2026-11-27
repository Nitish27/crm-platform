import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AccountUser, ActiveSession } from '@crm/contracts';
import type { Prisma, User } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import { generateToken, hashToken } from './auth-crypto.js';
import { SESSION_IDLE_MS, SESSION_LIFETIME_MS } from './auth-cookies.js';
import { lockAccount } from './auth-transactions.js';
import { AuthError } from './auth-error.js';
import { verifyPassword } from './password.js';

export type SessionContext = {
  id: string;
  userId: string;
  activeOrganizationId: string | null;
  user: AccountUser;
  expiresAt: Date;
};
function presentUser(
  user: Pick<User, 'id' | 'name' | 'email' | 'createdAt'>,
): AccountUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
    emailVerified: true,
  };
}
@Injectable()
export class SessionService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async create(
    tx: Prisma.TransactionClient,
    user: User,
    previousToken: string,
    userAgent: string,
  ): Promise<{ token: string; context: SessionContext }> {
    const token = generateToken();
    if (previousToken)
      await tx.session.updateMany({
        where: { tokenHash: hashToken(previousToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    const membership = await tx.organizationMembership.findFirst({
      where: { userId: user.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { organizationId: true },
    });
    const row = await tx.session.create({
      data: {
        userId: user.id,
        activeOrganizationId: membership?.organizationId ?? null,
        tokenHash: hashToken(token),
        userAgent: userAgent.slice(0, 500),
        expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
      },
    });
    return {
      token,
      context: {
        id: row.id,
        userId: user.id,
        activeOrganizationId: row.activeOrganizationId,
        user: presentUser(user),
        expiresAt: row.expiresAt,
      },
    };
  }

  async resolve(token: string, touch = false): Promise<SessionContext | null> {
    if (!token) return null;
    const row = await this.database.client.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            createdAt: true,
            emailVerifiedAt: true,
          },
        },
      },
    });
    const now = new Date();
    const idleCutoff = new Date(now.getTime() - SESSION_IDLE_MS);
    if (
      !row ||
      row.revokedAt ||
      row.expiresAt <= now ||
      row.lastSeenAt <= idleCutoff ||
      !row.user.emailVerifiedAt
    )
      return null;
    if (touch) {
      const updated = await this.database.client.session.updateMany({
        where: {
          id: row.id,
          revokedAt: null,
          expiresAt: { gt: now },
          lastSeenAt: { gt: idleCutoff },
        },
        data: { lastSeenAt: now },
      });
      if (!updated.count) return null;
    }
    return {
      id: row.id,
      userId: row.userId,
      activeOrganizationId: row.activeOrganizationId,
      user: presentUser(row.user),
      expiresAt: row.expiresAt,
    };
  }

  async list(context: SessionContext): Promise<ActiveSession[]> {
    const now = new Date();
    const rows = await this.database.client.session.findMany({
      where: {
        userId: context.userId,
        revokedAt: null,
        expiresAt: { gt: now },
        lastSeenAt: { gt: new Date(now.getTime() - SESSION_IDLE_MS) },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      id: row.id,
      userAgent: row.userAgent || 'Unknown browser',
      current: row.id === context.id,
      createdAt: row.createdAt.toISOString(),
      lastSeenAt: row.lastSeenAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    }));
  }

  async end(token: string): Promise<void> {
    if (token)
      await this.database.client.session.updateMany({
        where: { tokenHash: hashToken(token), revokedAt: null },
        data: { revokedAt: new Date() },
      });
  }

  async assertActive(
    tx: Prisma.TransactionClient,
    context: SessionContext,
  ): Promise<void> {
    const now = new Date();
    const row = await tx.session.findFirst({
      where: {
        id: context.id,
        userId: context.userId,
        revokedAt: null,
        expiresAt: { gt: now },
        lastSeenAt: { gt: new Date(now.getTime() - SESSION_IDLE_MS) },
      },
      select: { id: true },
    });
    if (!row) throw new AuthError('AUTH_REQUIRED');
  }

  async revoke(context: SessionContext, id: string): Promise<void> {
    await this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, context.userId);
      await this.assertActive(tx, context);
      const owned = await tx.session.findFirst({
        where: { id, userId: context.userId },
        select: { id: true },
      });
      if (!owned) throw new NotFoundException();
      await tx.session.updateMany({
        where: { id, userId: context.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  async revokeOthers(context: SessionContext, password: string): Promise<void> {
    const user = await this.database.client.user.findUniqueOrThrow({
      where: { id: context.userId },
      select: { passwordHash: true },
    });
    if (!(await verifyPassword(user.passwordHash, password)))
      throw new AuthError('INVALID_CREDENTIALS');
    await this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, context.userId);
      await this.assertActive(tx, context);
      const current = await tx.user.findUniqueOrThrow({
        where: { id: context.userId },
        select: { passwordHash: true },
      });
      if (current.passwordHash !== user.passwordHash)
        throw new AuthError('AUTH_REQUIRED');
      await tx.session.updateMany({
        where: {
          userId: context.userId,
          id: { not: context.id },
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    });
  }
}

import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { Registration, Login } from '@crm/contracts';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  AccountTokenService,
  type AccountTokenKind,
} from './account-token.service.js';
import { hashPassword, verifyPassword } from './password.js';
import { AuthError } from './auth-error.js';
import { generateToken } from './auth-crypto.js';
import { SessionService } from './session.service.js';
import { lockAccount } from './auth-transactions.js';
import { writeAudit } from '../audit/audit-writer.js';

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AccountTokenService) private readonly tokens: AccountTokenService,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}
  async onModuleInit(): Promise<void> {
    this.dummyHash = await hashPassword(generateToken());
  }
  async requestLink(email: string, kind: AccountTokenKind): Promise<void> {
    // Keep the expensive work equivalent for existing and unknown accounts.
    await verifyPassword(this.dummyHash, generateToken());
    await this.tokens.requestLink(email, kind);
  }
  async register(input: Registration): Promise<void> {
    const passwordHash = await hashPassword(input.password);
    if (
      await this.database.client.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      })
    )
      return;
    try {
      await this.database.client.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { email: input.email, name: input.name, passwordHash },
        });
        await this.tokens.issue(tx, user, 'verify');
        await writeAudit(tx, {
          accountUserId: user.id,
          actorUserId: user.id,
          action: 'account.registered',
          resourceId: user.id,
          resourceLabel: 'Account',
        });
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      )
        return;
      throw error;
    }
  }
  async login(input: Login, previousToken: string, userAgent: string) {
    const user = await this.database.client.user.findUnique({
      where: { email: input.email },
    });
    const valid = await verifyPassword(
      user?.passwordHash ?? this.dummyHash,
      input.password,
    );
    if (!user || !valid || !user.emailVerifiedAt)
      throw new AuthError('INVALID_CREDENTIALS');
    return this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, user.id);
      const current = await tx.user.findUnique({ where: { id: user.id } });
      if (
        !current ||
        !current.emailVerifiedAt ||
        current.passwordHash !== user.passwordHash
      )
        throw new AuthError('INVALID_CREDENTIALS');
      return this.sessions.create(tx, current, previousToken, userAgent);
    });
  }
}

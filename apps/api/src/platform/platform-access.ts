import { Inject, Injectable } from '@nestjs/common';
import type { PlatformRole } from '@crm/contracts';
import {
  SessionService,
  type SessionContext,
} from '../auth/session.service.js';
import { SafeProblem } from '../common/safe-problem.js';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class PlatformAccess {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  role(account: SessionContext) {
    return (
      this.config.PLATFORM_OPERATORS.find(
        ({ userId }) => userId === account.userId,
      )?.role ?? null
    );
  }

  require(account: SessionContext, required: PlatformRole) {
    const role = this.role(account);
    if (!role || (required === 'ADMIN' && role !== 'ADMIN'))
      throw new SafeProblem(
        'PLATFORM_FORBIDDEN',
        403,
        'This account does not have the required platform role.',
      );
  }

  async verify(
    db: Prisma.TransactionClient,
    account: SessionContext,
    required: PlatformRole,
  ) {
    this.require(account, required);
    await this.sessions.assertActive(db, account);
  }
}

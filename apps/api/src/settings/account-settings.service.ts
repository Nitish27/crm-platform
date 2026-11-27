import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  formattingLocaleSchema,
  type AccountSettings,
  type ProfileInput,
  type PreferencesInput,
  type AppearanceInput,
} from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  SessionService,
  type SessionContext,
} from '../auth/session.service.js';
import { lockAccount } from '../auth/auth-transactions.js';
import { SettingsError } from './settings-error.js';

@Injectable()
export class AccountSettingsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}
  async read(
    userId: string,
    tx: Pick<Prisma.TransactionClient, 'user'> = this.database.client,
  ): Promise<AccountSettings> {
    const row = await tx.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        createdAt: true,
        profileRevision: true,
        preference: true,
      },
    });
    if (!row) throw new NotFoundException();
    const preference = row.preference;
    return {
      profile: {
        name: row.name,
        email: row.email,
        emailVerified: true,
        createdAt: row.createdAt.toISOString(),
        revision: row.profileRevision,
      },
      preferences: {
        theme:
          preference?.theme === 'DARK'
            ? 'dark'
            : preference?.theme === 'LIGHT'
              ? 'light'
              : 'system',
        sidebarCollapsed: preference?.sidebarCollapsed ?? false,
        locale:
          formattingLocaleSchema.safeParse(preference?.locale).data ?? 'en',
        timeZone: preference?.timeZone ?? 'UTC',
        teamNotifications: preference?.teamNotifications ?? true,
        revision: preference?.revision ?? 0,
        reviewedAt: preference?.reviewedAt?.toISOString() ?? null,
        appearanceSavedAt: preference?.appearanceSavedAt?.toISOString() ?? null,
      },
    };
  }
  async preferences(context: SessionContext, input: PreferencesInput) {
    const { revision, ...values } = input;
    return this.changePreferences(context, revision, {
      ...values,
      reviewedAt: new Date(),
    });
  }
  async appearance(context: SessionContext, input: AppearanceInput) {
    const { revision, theme, sidebarCollapsed } = input;
    const themes = { dark: 'DARK', light: 'LIGHT', system: 'SYSTEM' } as const;
    return this.changePreferences(context, revision, {
      theme: themes[theme],
      sidebarCollapsed,
      appearanceSavedAt: new Date(),
    });
  }
  private async changePreferences(
    context: SessionContext,
    revision: number,
    changes: Pick<
      Prisma.UserPreferenceUncheckedCreateInput,
      | 'locale'
      | 'timeZone'
      | 'teamNotifications'
      | 'theme'
      | 'sidebarCollapsed'
      | 'reviewedAt'
      | 'appearanceSavedAt'
    >,
  ) {
    return this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, context.userId);
      await this.sessions.assertActive(tx, context);
      const current = await tx.userPreference.findUnique({
        where: { userId: context.userId },
      });
      if ((current?.revision ?? 0) !== revision) throw new SettingsError();
      await tx.userPreference.upsert({
        where: { userId: context.userId },
        create: { userId: context.userId, ...changes, revision: 1 },
        update: { ...changes, revision: { increment: 1 } },
      });
      return this.read(context.userId, tx);
    });
  }
  async profile(context: SessionContext, input: ProfileInput) {
    return this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, context.userId);
      await this.sessions.assertActive(tx, context);
      const changed = await tx.user.updateMany({
        where: { id: context.userId, profileRevision: input.revision },
        data: { name: input.name, profileRevision: { increment: 1 } },
      });
      if (changed.count !== 1) throw new SettingsError();
      return this.read(context.userId, tx);
    });
  }
}

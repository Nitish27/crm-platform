import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type {
  OrganizationCreation,
  OrganizationDirectory,
  OrganizationDirectoryQuery,
} from '@crm/contracts';
import { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  SessionService,
  type SessionContext,
} from '../auth/session.service.js';
import { SESSION_IDLE_MS } from '../auth/auth-cookies.js';
import { lockAccount } from '../auth/auth-transactions.js';
import { AuthError } from '../auth/auth-error.js';
import {
  OrganizationsRepository,
  presentOrganization,
} from './organizations.repository.js';
import { OrganizationError } from './organization-error.js';
import { createDefaultRoles } from '../authorization/default-roles.js';
import { createStarterPipeline } from '../crm/pipeline-defaults.js';
import { createDefaultLeadSettings } from '../crm/lead-settings-defaults.js';
import { writeAudit } from '../audit/audit-writer.js';
import { newTrialEnd } from '../billing/entitlements.js';
import { requireOpenWorkspace } from './workspace-state.js';
import { lockOrganization } from '../authorization/collaboration-transactions.js';

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(OrganizationsRepository)
    private readonly repository: OrganizationsRepository,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  async directory(
    context: SessionContext,
    query: OrganizationDirectoryQuery,
  ): Promise<OrganizationDirectory> {
    const [directory, active] = await Promise.all([
      this.repository.directory(context.userId, query),
      context.activeOrganizationId
        ? this.repository.membership(
            context.userId,
            context.activeOrganizationId,
          )
        : null,
    ]);
    const selected = active && !active.organization.suspendedAt ? active : null;
    if (context.activeOrganizationId && !selected)
      await this.database.client.session.updateMany({
        where: {
          id: context.id,
          userId: context.userId,
          activeOrganizationId: context.activeOrganizationId,
          activeOrganization: {
            OR: [
              { suspendedAt: { not: null } },
              { memberships: { none: { userId: context.userId } } },
            ],
          },
        },
        data: { activeOrganizationId: null },
      });
    return {
      ...directory,
      activeOrganization: selected ? presentOrganization(selected) : null,
    };
  }

  private async select(
    tx: Prisma.TransactionClient,
    context: SessionContext,
    organizationId: string,
  ) {
    const now = new Date();
    const result = await tx.session.updateMany({
      where: {
        id: context.id,
        userId: context.userId,
        revokedAt: null,
        expiresAt: { gt: now },
        lastSeenAt: { gt: new Date(now.getTime() - SESSION_IDLE_MS) },
      },
      data: { activeOrganizationId: organizationId },
    });
    if (result.count !== 1) throw new AuthError('AUTH_REQUIRED');
  }

  async create(context: SessionContext, input: OrganizationCreation) {
    const requestHash = createHash('sha256')
      .update(JSON.stringify([input.name, input.slug, input.timeZone]))
      .digest('hex');
    try {
      return await this.database.client.$transaction(async (tx) => {
        await lockAccount(tx, context.userId);
        await this.sessions.assertActive(tx, context);
        const previous = await tx.organizationCreation.findUnique({
          where: {
            userId_requestKey: {
              userId: context.userId,
              requestKey: input.requestKey,
            },
          },
        });
        if (previous) {
          if (previous.requestHash !== requestHash)
            throw new OrganizationError('REQUEST_CONFLICT');
          await lockOrganization(tx, previous.organizationId);
          const member = await tx.organizationMembership.findFirst({
            where: {
              userId: context.userId,
              organizationId: previous.organizationId,
            },
            include: { organization: true, role: true },
          });
          if (!member) throw new NotFoundException();
          requireOpenWorkspace(member.organization.suspendedAt);
          await this.select(tx, context, member.organizationId);
          return { organization: presentOrganization(member) };
        }
        const organization = await tx.organization.create({
          data: { name: input.name, slug: input.slug },
        });
        await tx.workspaceBilling.create({
          data: {
            organizationId: organization.id,
            trialEndsAt: newTrialEnd(organization.createdAt),
          },
        });
        await createStarterPipeline(tx, organization.id);
        const roles = await createDefaultRoles(tx, organization.id);
        await createDefaultLeadSettings(tx, organization.id);
        const role = roles.find((entry) => entry.key === 'OWNER')!;
        const member = await tx.organizationMembership.create({
          data: {
            organizationId: organization.id,
            userId: context.userId,
            roleId: role.id,
          },
          include: { organization: true, role: true },
        });
        await tx.organizationSetting.create({
          data: { organizationId: organization.id, timeZone: input.timeZone },
        });
        await tx.organizationCreation.create({
          data: {
            userId: context.userId,
            organizationId: organization.id,
            requestKey: input.requestKey,
            requestHash,
          },
        });
        await this.select(tx, context, organization.id);
        await writeAudit(tx, {
          organizationId: organization.id,
          actorUserId: context.userId,
          action: 'workspace.created',
          resourceId: organization.id,
          resourceLabel: organization.name,
        });
        return { organization: presentOrganization(member) };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new OrganizationError('SLUG_UNAVAILABLE');
      throw error;
    }
  }

  async switch(context: SessionContext, organizationId: string) {
    return this.database.client.$transaction(async (tx) => {
      await lockAccount(tx, context.userId);
      await this.sessions.assertActive(tx, context);
      const where = { userId: context.userId, organizationId };
      if (
        !(await tx.organizationMembership.findFirst({
          where,
          select: { id: true },
        }))
      )
        throw new NotFoundException();
      await lockOrganization(tx, organizationId);
      const member = await tx.organizationMembership.findFirst({
        where,
        include: { organization: true, role: true },
      });
      if (!member) throw new NotFoundException();
      requireOpenWorkspace(member.organization.suspendedAt);
      await this.select(tx, context, organizationId);
      return { activeOrganization: presentOrganization(member) };
    });
  }
}

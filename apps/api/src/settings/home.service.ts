import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { OptionalOnboardingStep, WorkspaceHome } from '@crm/contracts';
import { DatabaseService } from '../infrastructure/database.service.js';
import {
  AuthorizationService,
  roleAuthority,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { homeChecklist } from './home-checklist.js';
import { writeAudit } from '../audit/audit-writer.js';
import { AuditRepository } from '../audit/audit.repository.js';

@Injectable()
export class HomeService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(AuditRepository) private readonly audit: AuditRepository,
  ) {}
  async read(context: TenantContext): Promise<WorkspaceHome> {
    const actor = await this.authorization.require(
      context,
      'organization.read',
    );
    const permissions = roleAuthority(actor.role).permissions;
    const can = (key: (typeof permissions)[number]) =>
      permissions.includes(key);
    const db = this.database.client;
    const organization = await db.organization.findFirst({
      where: scopedOrganization(context, 'organization.read'),
      select: { setting: { select: { reviewedAt: true } } },
    });
    if (!organization) throw new NotFoundException();
    const membersWhere = {
      organizationId: context.organizationId,
      organization: scopedOrganization(context, 'members.read'),
    };
    const [
      memberCount,
      teamCount,
      people,
      pendingInvitations,
      preference,
      dismissed,
      activity,
    ] = await Promise.all([
      can('members.read')
        ? db.organizationMembership.count({ where: membersWhere })
        : null,
      can('teams.read')
        ? db.team.count({
            where: {
              organizationId: context.organizationId,
              organization: scopedOrganization(context, 'teams.read'),
            },
          })
        : null,
      can('members.read')
        ? db.organizationMembership.findMany({
            where: membersWhere,
            select: {
              id: true,
              user: { select: { name: true } },
              role: { select: { name: true } },
            },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            take: 5,
          })
        : [],
      can('members.invite')
        ? db.invitation.count({
            where: {
              organizationId: context.organizationId,
              organization: scopedOrganization(context, 'members.invite'),
              acceptedAt: null,
              revokedAt: null,
              expiresAt: { gt: new Date() },
            },
          })
        : null,
      db.userPreference.findUnique({
        where: { userId: context.userId },
        select: { reviewedAt: true },
      }),
      db.onboardingDismissal.findMany({
        where: {
          organizationId: context.organizationId,
          membershipId: context.membershipId,
          membership: {
            userId: context.userId,
            organization: scopedOrganization(context, 'organization.read'),
          },
        },
        select: { step: true },
      }),
      can('audit.read')
        ? this.audit.workspace(context, { q: '', limit: 5 })
        : null,
    ]);
    return {
      organizationId: context.organizationId,
      activityAvailable: can('audit.read'),
      activity: activity?.events ?? [],
      memberCount,
      teamCount,
      pendingInvitationCount: pendingInvitations,
      people: people.map((row) => ({
        id: row.id,
        name: row.user.name,
        role: row.role.name,
      })),
      checklist: homeChecklist({
        permissions,
        dismissed: dismissed.map((row) => row.step),
        preferencesReviewed: Boolean(preference?.reviewedAt),
        settingsReviewed: Boolean(organization.setting?.reviewedAt),
        memberCount,
        teamCount,
        pendingInvitations: pendingInvitations ?? 0,
      }),
    };
  }
  async dismiss(
    scope: CollaborationScope,
    step: OptionalOnboardingStep,
    skip: boolean,
  ) {
    return this.transactions.run(scope, 'organization.read', async (tx) => {
      const key = {
        organizationId: scope.tenant.organizationId,
        membershipId: scope.tenant.membershipId,
        step,
      };
      const before = await tx.onboardingDismissal.findUnique({
        where: { organizationId_membershipId_step: key },
      });
      if (skip)
        await tx.onboardingDismissal.upsert({
          where: { organizationId_membershipId_step: key },
          create: key,
          update: {},
        });
      else await tx.onboardingDismissal.deleteMany({ where: key });
      if (Boolean(before) !== skip) {
        const organization = await tx.organization.findUniqueOrThrow({
          where: { id: scope.tenant.organizationId },
          select: { name: true },
        });
        await writeAudit(tx, {
          accountUserId: scope.account.userId,
          actorUserId: scope.account.userId,
          action: skip ? 'onboarding.skipped' : 'onboarding.restored',
          resourceId: scope.tenant.organizationId,
          resourceLabel: organization.name,
          metadata: { fields: [step] },
        });
      }
      return { ok: true as const };
    });
  }
}

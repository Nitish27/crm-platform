import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  MAX_ATTACHMENT_BYTES,
  MAX_FILES_PER_RECORD,
  type ActivityFileInput,
  type ActivityInput,
  type ActivityRecord,
  type ActivityUpdate,
  type CrmErrorCode,
} from '@crm/contracts';
import {
  AuthorizationService,
  roleAuthority,
  roleGrantsInclude,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { auditRecord, requireRevision } from '../crm/crm-records.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  activityDisplay,
  activityRecord,
  activityResult,
  authorFields,
} from './activity-presenter.js';
import {
  activityParentPermissions,
  activityScope,
  parentKey,
  requireActivityParent,
} from './activity-scope.js';
import { attachmentContent } from './attachment-content.js';
import { applyActivityToLead, refreshLeadTouch } from '../crm/lead-touch.js';

const MAX_WORKSPACE_ATTACHMENT_BYTES = 64 * MAX_ATTACHMENT_BYTES;
const date = (value: string | null) =>
  value ? new Date(value + 'T00:00:00.000Z') : null;

@Injectable()
export class ActivitiesService {
  constructor(
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  private async checkAssignee(
    tx: Prisma.TransactionClient,
    scope: CollaborationScope,
    record: ActivityRecord,
    id: string | null,
  ) {
    await this.authorization.require(scope.tenant, 'crm.assign', tx);
    if (id === null) return;
    const member = await tx.organizationMembership.findUnique({
      where: {
        organizationId_id: { organizationId: scope.tenant.organizationId, id },
      },
      include: { role: { include: roleGrantsInclude } },
    });
    if (!member) throw new NotFoundException();
    const { permissions } = roleAuthority(member.role);
    if (
      !(
        [
          'activities.read',
          'activities.write',
          ...activityParentPermissions(record.kind),
        ] as const
      ).every((permission) => permissions.includes(permission))
    )
      throw new SafeProblem<CrmErrorCode>(
        'TASK_ASSIGNEE_UNAVAILABLE',
        409,
        'Choose a workspace member who can update tasks for this record.',
      );
  }

  create(scope: CollaborationScope, input: ActivityInput) {
    return this.transactions.run(scope, 'activities.write', async (tx) => {
      await this.authorization.require(scope.tenant, 'activities.read', tx);
      await requireActivityParent(tx, scope.tenant, input.record);
      const { organizationId, membershipId } = scope.tenant;
      const parent = parentKey(input.record);
      if (
        input.kind === 'TAG' &&
        (await tx.recordActivity.findFirst({
          where: {
            organizationId,
            ...parent,
            kind: 'TAG',
            title: { equals: input.title, mode: 'insensitive' },
          },
          select: { id: true },
        }))
      )
        throw new SafeProblem<CrmErrorCode>(
          'TAG_ALREADY_ADDED',
          409,
          'This record already has that tag.',
        );
      if (
        input.kind === 'TASK' &&
        input.assigneeMembershipId !== undefined &&
        input.assigneeMembershipId !== membershipId
      )
        await this.checkAssignee(
          tx,
          scope,
          input.record,
          input.assigneeMembershipId,
        );

      const author = await authorFields(tx, scope.tenant);
      const row = await tx.recordActivity.create({
        data: {
          organizationId,
          ...parent,
          ...author,
          kind: input.kind,
          title: input.title,
          body: input.kind === 'TAG' ? '' : input.body,
          ...(input.kind === 'CALL' || input.kind === 'MEETING'
            ? {
                occurredAt: new Date(input.occurredAt),
                outcome: input.outcome,
                direction: input.kind === 'CALL' ? input.direction : null,
                durationMinutes: input.durationMinutes,
              }
            : {}),
          ...(input.kind === 'TASK'
            ? {
                dueDate: date(input.dueDate),
                stage: input.status ?? 'TODO',
                priority: input.priority ?? 'NORMAL',
                assigneeMembershipId:
                  input.assigneeMembershipId === undefined
                    ? membershipId
                    : input.assigneeMembershipId,
              }
            : {}),
        },
        include: activityDisplay,
      });
      await auditRecord(tx, scope, 'activity.created', row.id);
      await applyActivityToLead(tx, this.authorization, scope, row, {
        move: true,
      });
      if (
        (input.kind === 'CALL' || input.kind === 'MEETING') &&
        input.followUp
      ) {
        // Saved with the call or meeting, so neither exists without the other.
        const task = await tx.recordActivity.create({
          data: {
            organizationId,
            ...parent,
            ...author,
            kind: 'TASK',
            title: input.followUp.title,
            body: '',
            dueDate: date(input.followUp.dueDate),
            stage: 'TODO',
            priority: 'NORMAL',
            assigneeMembershipId: membershipId,
          },
          select: { id: true },
        });
        await auditRecord(tx, scope, 'activity.created', task.id);
      }
      return activityResult(tx, scope.tenant, row);
    });
  }

  /** Pinning a note unpins the other notes on its record. */
  private async unpinOthers(
    tx: Prisma.TransactionClient,
    scope: CollaborationScope,
    record: ActivityRecord,
    id: string,
  ) {
    const { organizationId } = scope.tenant;
    const pinned = await tx.recordActivity.findMany({
      where: {
        organizationId,
        ...parentKey(record),
        kind: 'NOTE',
        pinnedAt: { not: null },
        id: { not: id },
      },
      select: { id: true },
    });
    if (!pinned.length) return;
    await tx.recordActivity.updateMany({
      where: { organizationId, id: { in: pinned.map((row) => row.id) } },
      data: { pinnedAt: null, revision: { increment: 1 } },
    });
    for (const row of pinned)
      await auditRecord(tx, scope, 'activity.updated', row.id);
  }

  update(scope: CollaborationScope, id: string, input: ActivityUpdate) {
    return this.transactions.run(scope, 'activities.write', async (tx) => {
      await this.authorization.require(scope.tenant, 'activities.read', tx);
      const current = await tx.recordActivity.findFirst({
        where: { ...activityScope(scope.tenant), id },
        include: activityDisplay,
      });
      if (!current) throw new NotFoundException();
      requireRevision(current, input.revision);
      if (current.kind !== input.kind)
        throw new SafeProblem<CrmErrorCode>(
          'ACTIVITY_KIND_MISMATCH',
          409,
          'This activity cannot be edited as that type.',
        );
      const fields = {
        title: input.title ?? current.title,
        body: input.body ?? current.body,
      };
      let dueDate = current.dueDate;
      let completedAt = current.completedAt;
      let assigneeMembershipId = current.assigneeMembershipId;
      let { stage, priority, occurredAt, outcome, direction, durationMinutes } =
        current;
      let pinnedAt = current.pinnedAt;
      if (input.kind === 'CALL' || input.kind === 'MEETING') {
        if (input.occurredAt) occurredAt = new Date(input.occurredAt);
        outcome = input.outcome ?? outcome;
        if (input.kind === 'CALL') direction = input.direction ?? direction;
        if (input.durationMinutes !== undefined)
          durationMinutes = input.durationMinutes;
      }
      if (input.kind === 'NOTE' && input.pinned !== undefined)
        pinnedAt = input.pinned ? (pinnedAt ?? new Date()) : null;
      if (input.kind === 'TASK') {
        priority = input.priority ?? priority;
        // A finished task keeps its stage, so reopening it returns it there.
        if (input.status && input.status !== 'DONE') stage = input.status;
        const completed = input.status
          ? input.status === 'DONE'
          : input.completed;
        if (input.dueDate !== undefined) dueDate = date(input.dueDate);
        if (completed !== undefined)
          completedAt = completed ? (completedAt ?? new Date()) : null;
        if (
          input.assigneeMembershipId !== undefined &&
          input.assigneeMembershipId !== assigneeMembershipId
        ) {
          await this.checkAssignee(
            tx,
            scope,
            activityRecord(current),
            input.assigneeMembershipId,
          );
          assigneeMembershipId = input.assigneeMembershipId;
        }
      }
      const completionChanged = completedAt !== current.completedAt;
      if (
        fields.title === current.title &&
        fields.body === current.body &&
        dueDate?.getTime() === current.dueDate?.getTime() &&
        !completionChanged &&
        stage === current.stage &&
        priority === current.priority &&
        assigneeMembershipId === current.assigneeMembershipId &&
        occurredAt.getTime() === current.occurredAt.getTime() &&
        outcome === current.outcome &&
        direction === current.direction &&
        durationMinutes === current.durationMinutes &&
        pinnedAt === current.pinnedAt
      )
        return activityResult(tx, scope.tenant, current);
      if (pinnedAt && !current.pinnedAt)
        await this.unpinOthers(tx, scope, activityRecord(current), id);
      const row = await tx.recordActivity.update({
        where: {
          organizationId_id: {
            organizationId: scope.tenant.organizationId,
            id,
          },
        },
        data: {
          ...fields,
          completedAt,
          dueDate,
          assigneeMembershipId,
          stage,
          priority,
          occurredAt,
          outcome,
          direction,
          durationMinutes,
          pinnedAt,
          revision: { increment: 1 },
        },
        include: activityDisplay,
      });
      await auditRecord(
        tx,
        scope,
        completionChanged
          ? completedAt
            ? 'activity.completed'
            : 'activity.reopened'
          : 'activity.updated',
        id,
      );
      if (
        occurredAt.getTime() !== current.occurredAt.getTime() ||
        outcome !== current.outcome
      )
        await applyActivityToLead(tx, this.authorization, scope, row, {
          move: outcome !== current.outcome,
        });
      return activityResult(tx, scope.tenant, row);
    });
  }

  remove(scope: CollaborationScope, id: string, revision: number) {
    return this.transactions.run(scope, 'activities.delete', async (tx) => {
      await this.authorization.require(scope.tenant, 'activities.read', tx);
      const current = await tx.recordActivity.findFirst({
        where: { ...activityScope(scope.tenant), id },
        select: { revision: true, leadId: true },
      });
      if (!current) throw new NotFoundException();
      requireRevision(current, revision);
      await tx.recordActivity.delete({
        where: {
          organizationId_id: {
            organizationId: scope.tenant.organizationId,
            id,
          },
        },
      });
      await auditRecord(tx, scope, 'activity.deleted', id);
      if (current.leadId)
        await refreshLeadTouch(tx, scope.tenant.organizationId, current.leadId);
      return { ok: true as const };
    });
  }

  upload(scope: CollaborationScope, input: ActivityFileInput) {
    return this.transactions.run(scope, 'activities.write', async (tx) => {
      await this.authorization.require(scope.tenant, 'activities.read', tx);
      await requireActivityParent(tx, scope.tenant, input.record);
      const content = attachmentContent(input.name, input.content);
      const { organizationId } = scope.tenant;
      const parent = parentKey(input.record);
      const count = await tx.recordActivity.count({
        where: { organizationId, ...parent, kind: 'FILE' },
      });
      const storage = await tx.activityAttachment.aggregate({
        where: { organizationId },
        _sum: { size: true },
      });
      if (
        count >= MAX_FILES_PER_RECORD ||
        (storage._sum.size ?? 0) + content.length >
          MAX_WORKSPACE_ATTACHMENT_BYTES
      )
        throw new SafeProblem<CrmErrorCode>(
          'ATTACHMENT_LIMIT',
          409,
          'This record or workspace has reached its attachment limit. Remove a file before adding another.',
        );
      const row = await tx.recordActivity.create({
        data: {
          organizationId,
          ...parent,
          ...(await authorFields(tx, scope.tenant)),
          kind: 'FILE',
          title: input.name,
          file: { create: { size: content.length, content } },
        },
        include: activityDisplay,
      });
      await auditRecord(tx, scope, 'activity.created', row.id);
      return activityResult(tx, scope.tenant, row);
    });
  }
}

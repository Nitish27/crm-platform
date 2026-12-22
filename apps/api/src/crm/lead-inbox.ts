import {
  OPEN_LEAD_STATUSES,
  type LeadListView,
  type LeadQueue,
  type LeadSort,
} from '@crm/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

const open = { status: { in: [...OPEN_LEAD_STATUSES] } };
const openTask = { kind: 'TASK' as const, completedAt: null };

/** Which leads a list view holds. Mine, Unassigned and Open hold open leads. */
export function leadViewWhere(
  context: TenantContext,
  view: LeadListView,
): Prisma.LeadWhereInput {
  switch (view) {
    case 'mine':
      return { ...open, ownerMembershipId: context.membershipId };
    case 'unassigned':
      return { ...open, ownerMembershipId: null };
    case 'open':
      return open;
    case 'closed':
      return { status: { in: ['DISQUALIFIED', 'CONVERTED'] } };
    case 'all':
      return {};
  }
}

/**
 * Which leads a chip holds. The task chips read tasks, so a member without
 * `activities.read` gets none of them.
 */
export function leadQueueWhere(
  queue: LeadQueue,
  at: {
    now: Date;
    responseMinutes: number;
    today: Date;
    readsActivities: boolean;
  },
): Prisma.LeadWhereInput {
  switch (queue) {
    case 'first_touch':
      return { status: 'NEW' };
    case 'over_target':
      return {
        status: 'NEW',
        createdAt: {
          lt: new Date(at.now.getTime() - at.responseMinutes * 60_000),
        },
      };
    case 'no_next_step':
      return at.readsActivities
        ? {
            status: { in: ['ATTEMPTING', 'CONNECTED', 'QUALIFIED'] },
            recordActivities: { none: openTask },
          }
        : { id: { in: [] } };
    case 'follow_up_due':
      return at.readsActivities
        ? {
            ...open,
            recordActivities: {
              some: { ...openTask, dueDate: { lte: at.today } },
            },
          }
        : { id: { in: [] } };
  }
}

/** Needs attention: earlier stage first, then longest in that stage. */
export function leadOrder(
  sort: LeadSort,
): Prisma.LeadOrderByWithRelationInput[] {
  switch (sort) {
    case 'attention':
      return [{ status: 'asc' }, { statusChangedAt: 'asc' }, { id: 'asc' }];
    case 'newest':
      return [{ createdAt: 'desc' }, { id: 'desc' }];
    case 'oldest':
      return [{ createdAt: 'asc' }, { id: 'asc' }];
  }
}

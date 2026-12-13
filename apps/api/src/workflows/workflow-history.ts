import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { WorkflowRunView } from '@crm/contracts';
import {
  AuthorizationService,
  roleAuthority,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import { pageCursor } from '../collaboration/collaboration.repository.js';
import { invalidCursor } from '../crm/crm-records.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';

const PAGE_SIZE = 20;
@Injectable()
export class WorkflowHistory {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}

  async list(context: TenantContext, workflowId: string, cursorId?: string) {
    const actor = await this.authorization.require(context, 'workflows.read');
    const { permissions } = roleAuthority(actor.role);
    const db = this.database.client;
    const organization = scopedOrganization(context, 'workflows.read');
    const whereWorkflow = {
      organizationId: context.organizationId,
      id: workflowId,
      organization,
    };
    const workflow = await db.workflow.findFirst({
      where: whereWorkflow,
      select: { revision: true, enabled: true },
    });
    if (!workflow) throw new NotFoundException();
    const where = {
      organizationId: context.organizationId,
      workflowId,
      workflow: whereWorkflow,
    };
    const cursor = cursorId
      ? await db.workflowRun.findFirst({
          where: { ...where, id: cursorId },
          select: { createdAt: true, id: true },
        })
      : null;
    if (cursorId && !cursor) throw invalidCursor();
    const rows = await db.workflowRun.findMany({
      where: {
        ...where,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: PAGE_SIZE + 1,
      include: { workflow: { select: { revision: true, enabled: true } } },
    });
    const runs = rows.slice(0, PAGE_SIZE).map((row): WorkflowRunView => {
      const kind = row.recordKind === 'lead' ? 'lead' : 'deal';
      const canSee =
        kind === 'lead'
          ? permissions.includes('leads.read')
          : permissions.includes('deals.read') &&
            permissions.includes('pipelines.read');
      return {
        id: row.id,
        status: row.status,
        attempts: row.attempts,
        createdAt: row.createdAt.toISOString(),
        availableAt: row.availableAt.toISOString(),
        finishedAt: row.finishedAt?.toISOString() ?? null,
        currentRevision:
          row.workflow.enabled &&
          row.workflowRevision === row.workflow.revision,
        error: row.error as WorkflowRunView['error'],
        record: canSee ? { kind, id: row.recordId } : null,
      };
    });
    return { runs, nextCursor: pageCursor(rows, PAGE_SIZE) };
  }
}

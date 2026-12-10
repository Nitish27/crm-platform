import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  sameDealRiskEvidence,
  salesSignalSchema,
  type DealRiskAssessment,
  type PermissionKey,
  type SalesSignal,
} from '@crm/contracts';
import { z } from 'zod';
import { requireGenerationBudget } from '../ai/generation-limit.js';
import { OpenAiStructuredText } from '../ai/structured-text.js';
import { writeAudit } from '../audit/audit-writer.js';
import {
  AuthorizationService,
  roleAuthority,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import {
  collectDealSignals,
  dealSignalDates,
  overdueDealTask,
} from './deal-signals.js';
import { readableDeal } from './deals.repository.js';

const weights = {
  PAST_CLOSE_DATE: 3,
  OVERDUE_TASK: 2,
  STALE: 2,
  MISSING_CLOSE_DATE: 1,
  MISSING_AMOUNT: 1,
  UNASSIGNED: 1,
} satisfies Record<SalesSignal, number>;
const action = 'deal.risk_prioritization_requested';
const orderSchema = z.strictObject({
  signals: z
    .array(salesSignalSchema)
    .min(2)
    .max(salesSignalSchema.options.length),
});
const changed = () =>
  new SafeProblem(
    'CRM_RECORD_CONFLICT',
    409,
    'The deal or its risk factors changed. Review the current assessment and try again.',
  );
const invalidOrder = () =>
  new SafeProblem(
    'AI_DEAL_RISK_GENERATION_FAILED',
    502,
    'AI could not prioritize these factors. The risk assessment is still available.',
  );

@Injectable()
export class DealRiskService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(OpenAiStructuredText) private readonly text: OpenAiStructuredText,
  ) {}

  read(context: TenantContext, id: string) {
    return this.database.client.$transaction(
      async (db) => {
        const actor = await this.authorization.require(
          context,
          'deals.read',
          db,
        );
        const assessment = await this.assess(
          db,
          context,
          id,
          roleAuthority(actor.role).permissions,
        );
        return {
          assessment,
          canPrioritize: Boolean(
            this.model(context.organizationId) &&
            assessment &&
            assessment.signals.length > 1,
          ),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async prioritize(scope: CollaborationScope, id: string, revision: number) {
    const { organizationId, userId } = scope.tenant;
    const { model, assessment } = await this.transactions.run(
      scope,
      'deals.read',
      async (db, actor) => {
        const assessment = await this.assess(
          db,
          scope.tenant,
          id,
          roleAuthority(actor.role).permissions,
        );
        const model = this.model(organizationId);
        if (!model)
          throw new SafeProblem(
            'AI_DEAL_RISK_UNAVAILABLE',
            503,
            'AI prioritization is unavailable for this workspace.',
          );
        if (
          !assessment ||
          assessment.revision !== revision ||
          assessment.signals.length < 2
        )
          throw changed();
        await requireGenerationBudget(
          db,
          organizationId,
          action,
          'The workspace has reached its deal risk prioritization limit.',
        );
        await writeAudit(db, {
          organizationId,
          actorUserId: userId,
          action,
          resourceId: id,
          resourceLabel: 'Deal risk assessment',
        });
        return { model, assessment };
      },
    );
    const { signals } = await this.text
      .generate(
        {
          model,
          instructions:
            'Order the provided CRM risk factor codes by which a sales rep should review first. Favor missed close dates and scheduled follow-ups over missing administrative fields. Return every provided code exactly once.',
          input: JSON.stringify({ signals: assessment.signals }),
          formatName: 'deal_risk_priorities',
          maxOutputTokens: 600,
          schema: {
            type: 'object',
            properties: {
              signals: {
                type: 'array',
                items: { type: 'string', enum: assessment.signals },
              },
            },
            required: ['signals'],
            additionalProperties: false,
          },
        },
        orderSchema,
      )
      .catch(() => {
        throw invalidOrder();
      });
    if (
      signals.length !== assessment.signals.length ||
      new Set(signals).size !== signals.length ||
      signals.some((signal) => !assessment.signals.includes(signal))
    )
      throw invalidOrder();

    return this.transactions.run(scope, 'deals.read', async (db, actor) => {
      const current = await this.assess(
        db,
        scope.tenant,
        id,
        roleAuthority(actor.role).permissions,
      );
      if (
        !current ||
        !this.model(organizationId) ||
        !sameDealRiskEvidence(assessment, current)
      )
        throw changed();
      return { assessment: { ...current, signals } };
    });
  }

  private model(organizationId: string) {
    return this.config.OPENAI_API_KEY &&
      this.config.AI_DEAL_RISK_WORKSPACES.includes(organizationId)
      ? this.config.AI_DEAL_RISK_MODEL
      : undefined;
  }

  private async assess(
    db: Prisma.TransactionClient,
    context: TenantContext,
    id: string,
    permissions: PermissionKey[],
  ): Promise<DealRiskAssessment | null> {
    await this.authorization.require(context, 'pipelines.read', db);
    const dates = dealSignalDates();
    const includesTasks = permissions.includes('activities.read');
    const deal = await db.deal.findFirst({
      where: { ...readableDeal(context), id },
      select: {
        stage: { select: { kind: true } },
        revision: true,
        expectedCloseDate: true,
        amount: true,
        ownerMembershipId: true,
        updatedAt: true,
        recordActivities: {
          where: overdueDealTask(context, dates.today),
          take: 1,
          select: { id: true },
        },
      },
    });
    if (!deal) throw new NotFoundException();
    if (deal.stage.kind !== 'OPEN') return null;
    const signals = collectDealSignals(
      { ...deal, recordActivities: includesTasks ? deal.recordActivities : [] },
      dates,
    ).sort((a, b) => weights[b] - weights[a]);
    const score = signals.reduce((total, signal) => total + weights[signal], 0);
    return {
      revision: deal.revision,
      asOf: dates.today.toISOString().slice(0, 10),
      includesTasks,
      level: score >= 4 ? 'HIGH' : score >= 2 ? 'MEDIUM' : 'LOW',
      signals,
    };
  }
}

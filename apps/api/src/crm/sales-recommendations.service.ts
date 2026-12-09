import { Inject, Injectable } from '@nestjs/common';
import {
  rankedSalesSignalsSchema,
  salesSignalSchema,
  type SalesReportQuery,
} from '@crm/contracts';
import { requireGenerationBudget } from '../ai/generation-limit.js';
import { OpenAiStructuredText } from '../ai/structured-text.js';
import { writeAudit } from '../audit/audit-writer.js';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { requireSalesRead } from './sales-access.js';
import { salesRecommendationCandidates } from './sales-recommendation-candidates.js';

const action = 'sales.recommendations_requested';
const instructions = [
  'Prioritize the next actions for a CRM sales team using only the provided evidence.',
  'Return up to five distinct references in priority order and choose one listed signal per reference.',
  'Prioritize time-sensitive follow-ups and past dates. Consider missing information and inactivity.',
  'References are temporary numbers. Copy each signal exactly from the matching candidate.',
].join(' ');
const invalidResult = () =>
  new SafeProblem(
    'AI_SALES_GENERATION_FAILED',
    502,
    'The model did not produce usable sales recommendations. Try again.',
  );

@Injectable()
export class SalesRecommendationsService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(OpenAiStructuredText) private readonly text: OpenAiStructuredText,
  ) {}

  async access(context: TenantContext) {
    await requireSalesRead(this.authorization, context);
    return { available: Boolean(this.model(context.organizationId)) };
  }

  async generate(scope: CollaborationScope, filters: SalesReportQuery) {
    const { organizationId, userId: actorUserId } = scope.tenant;
    const { model, candidates } = await this.transactions.run(
      scope,
      'sales.read',
      async (db) => {
        await requireSalesRead(this.authorization, scope.tenant, db);
        const model = this.requireModel(organizationId);
        const candidates = await salesRecommendationCandidates(
          db,
          scope.tenant,
          filters,
        );
        if (candidates.length) {
          await requireGenerationBudget(
            db,
            organizationId,
            action,
            'The workspace has reached its sales recommendation limit.',
          );
          await writeAudit(db, {
            organizationId,
            actorUserId,
            action,
            resourceId: organizationId,
            resourceLabel: 'Sales recommendations',
          });
        }
        return { model, candidates };
      },
    );
    const analyzedDeals = candidates.length;
    if (!analyzedDeals)
      return { ...filters, analyzedDeals, recommendations: [] };

    const { picks } = await this.text
      .generate(
        {
          model,
          instructions,
          input: JSON.stringify({
            candidates: candidates.map(({ signals }, index) => ({
              ref: index + 1,
              signals,
            })),
          }),
          formatName: 'ranked_sales_signals',
          maxOutputTokens: 1500,
          schema: {
            type: 'object',
            properties: {
              picks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    ref: { type: 'integer' },
                    signal: { type: 'string', enum: salesSignalSchema.options },
                  },
                  required: ['ref', 'signal'],
                  additionalProperties: false,
                },
              },
            },
            required: ['picks'],
            additionalProperties: false,
          },
        },
        rankedSalesSignalsSchema,
      )
      .catch(() => {
        throw invalidResult();
      });
    if (new Set(picks.map(({ ref }) => ref)).size !== picks.length)
      throw invalidResult();
    const selected = picks.map(({ ref, signal }) => {
      const row = candidates[ref - 1];
      if (!row?.signals.includes(signal)) throw invalidResult();
      return { row, signal };
    });

    return this.transactions.run(scope, 'sales.read', async (db) => {
      await requireSalesRead(this.authorization, scope.tenant, db);
      this.requireModel(organizationId);
      const current = await salesRecommendationCandidates(
        db,
        scope.tenant,
        filters,
        selected.map(({ row }) => row.id),
      );
      const byId = new Map(current.map((row) => [row.id, row]));
      const recommendations = selected.flatMap(({ row, signal }) => {
        const latest = byId.get(row.id);
        if (
          latest?.revision !== row.revision ||
          !latest.signals.includes(signal)
        )
          return [];
        return [{ dealId: latest.id, dealName: latest.name, signal }];
      });
      if (!recommendations.length)
        throw new SafeProblem(
          'CRM_RECORD_CONFLICT',
          409,
          'The selected deals changed. Generate recommendations again.',
        );
      return { ...filters, analyzedDeals, recommendations };
    });
  }

  private model(organizationId: string) {
    return this.config.OPENAI_API_KEY &&
      this.config.AI_SALES_WORKSPACES.includes(organizationId)
      ? this.config.AI_SALES_MODEL
      : undefined;
  }

  private requireModel(organizationId: string) {
    const model = this.model(organizationId);
    if (!model)
      throw new SafeProblem(
        'AI_SALES_UNAVAILABLE',
        503,
        'Sales recommendations are unavailable for this workspace.',
      );
    return model;
  }
}

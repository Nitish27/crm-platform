import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  LEAD_SCORE_MIN_OUTCOMES,
  LEAD_SCORE_MODEL,
  LEAD_SCORE_SAMPLE_LIMIT,
  canScoreFromHistory,
  isLeadScorable,
  leadScoreSnapshotSchema,
  type CrmErrorCode,
  type LeadScoreSnapshot,
} from '@crm/contracts';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DatabaseService } from '../infrastructure/database.service.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { auditRecord, requireRevision } from './crm-records.js';
import { estimateLeadScore, leadScoreFields } from './lead-score-model.js';

const leadScope = (context: TenantContext) => ({
  organizationId: context.organizationId,
  organization: scopedOrganization(context, 'leads.read'),
});
const recent = [
  { updatedAt: 'desc' },
  { id: 'asc' },
] satisfies Prisma.LeadOrderByWithRelationInput[];

@Injectable()
export class LeadScoringService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
  ) {}

  readiness(context: TenantContext, id: string) {
    return this.database.client.$transaction(
      async (db) => {
        await this.authorization.require(context, 'leads.read', db);
        const where = leadScope(context);
        const lead = await db.lead.findFirst({
          where: { ...where, id },
          select: { id: true },
        });
        if (!lead) throw new NotFoundException();
        return {
          history: {
            converted: await db.lead.count({
              where: { ...where, status: 'CONVERTED' },
              take: LEAD_SCORE_SAMPLE_LIMIT,
            }),
            disqualified: await db.lead.count({
              where: { ...where, status: 'DISQUALIFIED' },
              take: LEAD_SCORE_SAMPLE_LIMIT,
            }),
          },
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  score(scope: CollaborationScope, id: string, revision: number) {
    return this.transactions.run(scope, 'leads.update', async (db) => {
      await this.authorization.require(scope.tenant, 'leads.read', db);
      const where = leadScope(scope.tenant);
      const lead = await db.lead.findFirst({
        where: { ...where, id },
        select: { ...leadScoreFields, status: true, revision: true },
      });
      if (!lead) throw new NotFoundException();
      requireRevision(lead, revision);
      if (!isLeadScorable(lead.status))
        throw new SafeProblem<CrmErrorCode>(
          'LEAD_SCORING_CLOSED',
          409,
          'Scoring is available for open leads.',
        );

      const converted = await this.history(db, where, 'CONVERTED');
      const disqualified = await this.history(db, where, 'DISQUALIFIED');
      const history = {
        converted: converted.length,
        disqualified: disqualified.length,
      };
      if (!canScoreFromHistory(history))
        throw new SafeProblem<CrmErrorCode>(
          'LEAD_SCORING_INSUFFICIENT_HISTORY',
          409,
          `The workspace needs at least ${LEAD_SCORE_MIN_OUTCOMES} converted and ${LEAD_SCORE_MIN_OUTCOMES} disqualified leads to generate a score.`,
        );

      const { organizationId } = scope.tenant;
      const identity = { organizationId, leadId: id };
      const existing = await db.leadScore.findUnique({
        where: { organizationId_leadId: identity },
        select: { snapshot: true },
      });
      const previous = leadScoreSnapshotSchema.safeParse(existing?.snapshot);
      const score: LeadScoreSnapshot = {
        model: LEAD_SCORE_MODEL,
        ...estimateLeadScore(lead, converted, disqualified),
        history,
        leadRevision: revision,
        generatedAt: previous.success
          ? previous.data.generatedAt
          : new Date().toISOString(),
      };
      if (
        previous.success &&
        JSON.stringify(previous.data) ===
          JSON.stringify(leadScoreSnapshotSchema.parse(score))
      )
        return { score: previous.data };

      score.generatedAt = new Date().toISOString();
      await db.leadScore.upsert({
        where: { organizationId_leadId: identity },
        create: { ...identity, snapshot: score },
        update: { snapshot: score },
      });
      await auditRecord(db, scope, 'lead.scored', id);
      return { score };
    });
  }

  private history(
    db: Prisma.TransactionClient,
    scope: ReturnType<typeof leadScope>,
    status: 'CONVERTED' | 'DISQUALIFIED',
  ) {
    return db.lead.findMany({
      where: { ...scope, status },
      orderBy: recent,
      take: LEAD_SCORE_SAMPLE_LIMIT,
      select: leadScoreFields,
    });
  }
}

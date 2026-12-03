import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, toast } from '@crm/ui';
import {
  LEAD_SCORE_FACTOR_LABELS,
  LEAD_SCORE_MIN_OUTCOMES,
  canScoreFromHistory,
  isLeadScorable,
  type LeadScoreSnapshot,
  type LeadView,
} from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { useRegionalFormat } from '../settings/use-regional-format';
import { generateLeadScore } from './api';
import { leadScoreReadinessOptions, refreshCrm } from './queries';

const impactLabels = {
  HIGHER: 'Raised score',
  LOWER: 'Lowered score',
  NEUTRAL: 'No effect',
};

export function LeadScoring({
  context,
  lead,
}: {
  context: CollaborationContext;
  lead: LeadView;
}) {
  const open = isLeadScorable(lead.status);
  const cache = useQueryClient();
  const readiness = useQuery({
    ...leadScoreReadinessOptions(context, lead.id),
    enabled: open,
  });
  const generate = useMutation({
    mutationFn: (revision: number) =>
      generateLeadScore(context, lead.id, revision),
    onSuccess: () => toast.success('Lead score saved'),
    onSettled: () => refreshCrm(cache, context),
  });
  const canUpdate = context.access.permissions.includes('leads.update');
  const history = readiness.data?.history;
  const canScore = history && canScoreFromHistory(history);
  if (!open && !lead.score) return null;

  return (
    <section className="lead-scoring" aria-labelledby="lead-scoring-heading">
      <h2 id="lead-scoring-heading">AI lead score</h2>
      {lead.score ? (
        <ScoreDetails
          score={lead.score}
          stale={lead.score.leadRevision !== lead.revision}
          open={open}
        />
      ) : (
        <p>Use workspace outcomes to help prioritize follow-up.</p>
      )}
      {open && (
        <>
          {readiness.isPending && (
            <p role="status">Checking workspace outcomes…</p>
          )}
          {readiness.isError && (
            <div className="lead-scoring-actions">
              <span>Unable to check outcome history.</span>
              <Button
                variant="secondary"
                onClick={() => void readiness.refetch()}
              >
                Try again
              </Button>
            </div>
          )}
          {readiness.isSuccess && !canScore && (
            <p role="status">
              Scoring requires {LEAD_SCORE_MIN_OUTCOMES} converted and{' '}
              {LEAD_SCORE_MIN_OUTCOMES} disqualified leads. This workspace has{' '}
              {history?.converted} converted and {history?.disqualified}{' '}
              disqualified.
            </p>
          )}
          {readiness.isSuccess && canScore && canUpdate && (
            <div className="lead-scoring-actions">
              <Button
                variant="secondary"
                disabled={generate.isPending}
                onClick={() => generate.mutate(lead.revision)}
              >
                {generate.isPending
                  ? 'Scoring…'
                  : lead.score
                    ? 'Refresh score'
                    : 'Generate score'}
              </Button>
            </div>
          )}
          <AuthFeedback error={generate.error} />
        </>
      )}
    </section>
  );
}

function ScoreDetails({
  score,
  stale,
  open,
}: {
  score: LeadScoreSnapshot;
  stale: boolean;
  open: boolean;
}) {
  const { date } = useRegionalFormat();
  return (
    <>
      <div className="lead-scoring-result" role="status">
        <strong>{score.value} / 100</strong>
        {open && stale && (
          <span>
            This lead changed since scoring. Refresh the score before using it.
          </span>
        )}
        {!open && <span>Saved before the lead was closed.</span>}
      </div>
      <p>
        Based on {score.history.converted} converted and{' '}
        {score.history.disqualified} disqualified leads. Generated{' '}
        {date(score.generatedAt)}.
      </p>
      <h3>Scoring factors</h3>
      <dl className="crm-fields">
        {score.factors.map(({ key, present, impact }) => (
          <div key={key}>
            <dt>{LEAD_SCORE_FACTOR_LABELS[key]}</dt>
            <dd>
              {present ? 'Recorded' : 'Missing'} · {impactLabels[impact]}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

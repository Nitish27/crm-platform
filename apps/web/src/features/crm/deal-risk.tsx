import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEAL_RISK_LABELS,
  salesRecommendationLabels,
  sameDealRiskEvidence,
} from '@crm/contracts';
import { Button, StatusMessage } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { closeDate } from './deal-format';
import { dealRiskOptions, prioritizeDealRisk } from './deals-api';
import { refreshAfterConflict } from './queries';

export function DealRisk({
  context,
  id,
  revision,
}: {
  context: CollaborationContext;
  id: string;
  revision: number;
}) {
  const result = useQuery(dealRiskOptions(context, id, revision));
  const client = useQueryClient();
  const priority = useMutation({
    mutationFn: (currentRevision: number) =>
      prioritizeDealRisk(context, id, currentRevision),
    onError: (error) => refreshAfterConflict(client, context, error),
    gcTime: 0,
  });
  const assessment = result.isSuccess ? result.data.assessment : null;
  const ordered = priority.data?.assessment;
  const prioritized =
    result.data?.canPrioritize &&
    assessment &&
    ordered &&
    sameDealRiskEvidence(assessment, ordered);
  if (result.isSuccess && !assessment) return null;
  return (
    <section className="deal-risk" aria-labelledby="deal-risk-heading">
      <h2 id="deal-risk-heading">Deal risk</h2>
      {result.isPending && <p role="status">Checking deal risk…</p>}
      {result.isError && (
        <StatusMessage
          tone="error"
          title="Unable to assess this deal"
          action={
            <Button variant="secondary" onClick={() => void result.refetch()}>
              Try again
            </Button>
          }
        >
          {result.error.message}
        </StatusMessage>
      )}
      {assessment && (
        <>
          <div className="deal-risk-status" role="status">
            <strong>{DEAL_RISK_LABELS[assessment.level]} risk</strong>
            <span className="activity-meta">
              {closeDate(assessment.asOf)} · UTC
            </span>
          </div>
          <p className="activity-meta">
            {assessment.includesTasks
              ? 'Based on deal fields and overdue tasks.'
              : 'Based on deal fields. Task evidence requires Activities access.'}
          </p>
          {assessment.signals.length ? (
            <>
              <h3>{prioritized ? 'AI-prioritized factors' : 'Risk factors'}</h3>
              <ol className="deal-risk-factors">
                {(prioritized ? ordered.signals : assessment.signals).map(
                  (signal) => (
                    <li key={signal}>
                      <strong>{salesRecommendationLabels[signal].title}</strong>
                      <p>{salesRecommendationLabels[signal].evidence}</p>
                    </li>
                  ),
                )}
              </ol>
            </>
          ) : (
            <p>No risk factors detected in the available records.</p>
          )}
          {result.data?.canPrioritize && (
            <Button
              variant="secondary"
              disabled={priority.isPending}
              onClick={() => priority.mutate(assessment.revision)}
            >
              {priority.isPending
                ? 'Prioritizing…'
                : prioritized
                  ? 'Reprioritize with AI'
                  : 'Prioritize with AI'}
            </Button>
          )}
          <AuthFeedback error={priority.error} />
        </>
      )}
    </section>
  );
}

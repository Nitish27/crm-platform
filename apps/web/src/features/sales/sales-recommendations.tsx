import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  salesRecommendationLabels,
  type SalesReportQuery,
  type SalesSignal,
} from '@crm/contracts';
import { Button } from '@crm/ui';
import { ActivityForm } from '../activities/activity-form';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import {
  generateSalesRecommendations,
  salesRecommendationsAccessOptions,
} from './sales-api';

export function SalesRecommendations({
  context,
  period,
}: {
  context: CollaborationContext;
  period: SalesReportQuery;
}) {
  const access = useQuery(salesRecommendationsAccessOptions(context));
  const [task, setTask] = useState<{ dealId: string; signal: SalesSignal }>();
  const generate = useMutation({
    mutationFn: () => generateSalesRecommendations(context, period),
  });
  const canCreateTask =
    context.access.permissions.includes('activities.read') &&
    context.access.permissions.includes('activities.write');
  if (!access.data?.available) return null;

  return (
    <section
      className="sales-recommendations"
      aria-labelledby="sales-recommendations-heading"
    >
      <header className="sales-recommendations-header">
        <div>
          <h2 id="sales-recommendations-heading">AI sales recommendations</h2>
          <p>
            Review open {period.currency} deals closing by the end of{' '}
            {period.month} or without a close date.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => generate.mutate()}
          disabled={generate.isPending}
        >
          {generate.isPending
            ? 'Reviewing deals…'
            : generate.data
              ? 'Refresh recommendations'
              : 'Generate recommendations'}
        </Button>
      </header>
      <AuthFeedback error={generate.error} />
      {generate.data && (
        <>
          <p role="status">
            {generate.data.analyzedDeals
              ? `Reviewed ${generate.data.analyzedDeals} ${generate.data.analyzedDeals === 1 ? 'deal' : 'deals'} with follow-up signals.`
              : 'No open deals match the follow-up signals for these filters.'}
          </p>
          <ol className="sales-recommendation-list">
            {generate.data.recommendations.map((recommendation) => {
              const action = salesRecommendationLabels[recommendation.signal];
              return (
                <li key={recommendation.dealId}>
                  <h3>{action.title}</h3>
                  <Link
                    to="/deals/$dealId"
                    params={{ dealId: recommendation.dealId }}
                  >
                    {recommendation.dealName}
                  </Link>
                  <p>{action.evidence}</p>
                  {canCreateTask && (
                    <Button
                      variant="secondary"
                      size="sm"
                      id={'sales-task-' + recommendation.dealId}
                      onClick={() => setTask(recommendation)}
                    >
                      Draft task
                    </Button>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
      {task && (
        <ActivityForm
          context={context}
          kind="TASK"
          record={{ kind: 'deal', id: task.dealId }}
          initial={{
            title: salesRecommendationLabels[task.signal].title,
            body: salesRecommendationLabels[task.signal].evidence,
          }}
          close={() => setTask(undefined)}
          returnFocus={'sales-task-' + task.dealId}
        />
      )}
    </section>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Button, InfoTip, Skeleton } from '@crm/ui';
import { currentData } from '../../app/current-data';
import {
  attentionOptions,
  leadsOptions,
  pipelineOptions,
  summaryOptions,
  teamOptions,
} from './dashboard-api';
import { amountFormat } from './dashboard-format';
import { canUseWidget } from './dashboard-layout';
import { findInsights, insightRules } from './insights';
import { useDashboard } from './use-dashboard';
import { Empty, Widget } from './widget';

const toneLabels = { good: 'Good', bad: 'Needs a look', neutral: 'Note' };

/** Reads the same cached answers as the other widgets, never its own. */
export function InsightsWidget() {
  const { context, query, filters, format, openRecords, showSignal, widgets } =
    useDashboard();
  const { permissions } = context.access;
  const summary = useQuery(summaryOptions(context, query));
  const pipeline = useQuery(pipelineOptions(context, filters));
  const attention = useQuery(attentionOptions(context, filters));
  const leads = useQuery({
    ...leadsOptions(context, query),
    enabled: canUseWidget('funnel', permissions),
  });
  const team = useQuery({
    ...teamOptions(context, query),
    enabled: canUseWidget('team', permissions) && filters.owner === undefined,
  });
  const sources = [summary, pipeline, attention, leads, team];
  const loading = sources.some(({ isLoading }) => isLoading);
  const failed = sources.some(({ isError }) => isError);
  const data = currentData(summary);
  const found = findInsights(
    {
      summary: data,
      pipeline: currentData(pipeline),
      attention: currentData(attention),
      leads: currentData(leads),
      team: currentData(team),
    },
    {
      amount: amountFormat(format.locale, data?.currency ?? null),
      locale: format.locale,
    },
  );
  return (
    <Widget
      id="insights"
      title="What stands out"
      info={
        <InfoTip label="The rules behind these findings">
          <p>
            Fixed rules check the numbers on this page. This is not AI, and it
            does not predict anything. A finding appears when:
          </p>
          <ul>
            {insightRules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </InfoTip>
      }
      actions={<span className="dash-tag">Rule based</span>}
    >
      {loading ? (
        <div role="status" aria-label="Loading findings">
          <Skeleton style={{ height: 200 }} />
        </div>
      ) : (
        <>
          {found.length ? (
            <ul className="dash-insights">
              {found.map(({ id, tone, text, action }) => (
                <li key={id} data-tone={tone}>
                  <p>
                    <span className="sr-only">{toneLabels[tone]}: </span>
                    {text}
                  </p>
                  {action &&
                    ('records' in action ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openRecords(action.records)}
                      >
                        {action.label}
                      </Button>
                    ) : (
                      widgets.includes('attention') && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            showSignal(action.signal);
                            const heading = document.getElementById(
                              'dashboard-attention',
                            );
                            heading?.focus({ preventScroll: true });
                            heading?.scrollIntoView({ block: 'center' });
                          }}
                        >
                          {action.label}
                        </Button>
                      )
                    ))}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nothing crosses a threshold for this period.</Empty>
          )}
          {failed && (
            <p className="dash-note">
              Some numbers could not be loaded, so this may be incomplete.
            </p>
          )}
        </>
      )}
    </Widget>
  );
}

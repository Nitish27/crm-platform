import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { BarList, InfoTip, Segmented } from '@crm/ui';
import type { DashboardPipeline } from '@crm/contracts';
import { pipelineOptions } from './dashboard-api';
import { amountFormat, plural } from './dashboard-format';
import { useDashboard } from './use-dashboard';
import { Empty, Widget, WidgetData } from './widget';

export function PipelineWidget() {
  const { context, filters, format, openRecords } = useDashboard();
  const pipeline = useQuery(pipelineOptions(context, filters));
  const [measure, setMeasure] = useState<'value' | 'deals'>('value');
  return (
    <Widget
      id="pipeline"
      title="Open pipeline"
      info={
        <InfoTip label="How the open pipeline is counted">
          All open deals right now, whatever the period. Weighted value is each
          deal’s value times the win chance of its stage. Age counts from the
          day a deal was added, because stage changes are not recorded.
        </InfoTip>
      }
      actions={
        <Segmented
          label="Measure"
          value={measure}
          options={[
            { value: 'value', label: 'Value' },
            { value: 'deals', label: 'Deals' },
          ]}
          onValueChange={setMeasure}
        />
      }
    >
      <WidgetData query={pipeline} loading="the open pipeline" height={300}>
        {(data) => {
          if (!data.count) return <Empty>There are no open deals here.</Empty>;
          const amount = amountFormat(format.locale, data.currency);
          const size = (stage: DashboardPipeline['stages'][number]) =>
            measure === 'value' ? Number(stage.amount) : stage.count;
          const top = Math.max(...data.stages.map(size), 1);
          const pipelines = [
            ...new Map(
              data.stages.map(({ pipeline }) => [pipeline.id, pipeline.name]),
            ),
          ];
          return (
            <>
              <dl className="dash-facts">
                <Fact label="Open" value={amount.short(data.amount)} />
                <Fact label="Weighted" value={amount.short(data.weighted)} />
                <Fact
                  label="Average age"
                  value={`${Math.round(data.averageAgeDays ?? 0)} days`}
                />
              </dl>
              {pipelines.map(([id, name]) => {
                const stages = data.stages.filter(
                  ({ pipeline }) => pipeline.id === id,
                );
                return (
                  <div key={id} className="dash-pipeline">
                    {pipelines.length > 1 && (
                      <h3>
                        <Link to="/deals" search={{ pipelineId: id }}>
                          {name}
                        </Link>
                      </h3>
                    )}
                    <BarList
                      label={`${name} stages`}
                      items={stages.map((stage) => ({
                        key: stage.id,
                        label: stage.name,
                        share: size(stage) / top,
                        ...(measure === 'value'
                          ? { part: Number(stage.weighted) / top }
                          : {}),
                        value:
                          measure === 'value'
                            ? amount.short(stage.amount)
                            : plural(format.locale, stage.count, 'deal'),
                        detail: [
                          measure === 'value'
                            ? plural(format.locale, stage.count, 'deal')
                            : amount.short(stage.amount),
                          `${stage.probability}% chance`,
                          ...(stage.averageAgeDays === null
                            ? []
                            : [`${Math.round(stage.averageAgeDays)} days old`]),
                        ].join(' · '),
                      }))}
                      onSelect={(stageId) => {
                        const stage = stages.find(({ id }) => id === stageId);
                        if (stage)
                          openRecords({
                            set: 'open',
                            stageId,
                            title: `Open deals in ${stage.name}`,
                            description: `${stage.pipeline.name} pipeline, largest first`,
                          });
                      }}
                    />
                  </div>
                );
              })}
              {measure === 'value' && (
                <p className="dash-note">
                  The solid part of each bar is the weighted value.
                </p>
              )}
            </>
          );
        }}
      </WidgetData>
    </Widget>
  );
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

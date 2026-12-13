import { useState } from 'react';
import {
  BarList,
  InfoTip,
  ProgressBar,
  Segmented,
  Sparkline,
  TimeChart,
} from '@crm/ui';
import { GuideSection } from './guide-section';

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const current = [12, 18, 9, 24, 21, 30];
const plain = (value: number) => String(value);

export function ChartExamples() {
  const [kind, setKind] = useState<'bar' | 'line'>('bar');
  return (
    <GuideSection
      id="charts"
      title="Charts that read in words too"
      description="Every chart has a table view or its numbers beside it. The numbers below are placeholders."
    >
      <div className="example-actions">
        <Segmented
          label="Chart type"
          value={kind}
          options={[
            { value: 'bar', label: 'Bars' },
            { value: 'line', label: 'Lines' },
          ]}
          onValueChange={setKind}
        />
        <InfoTip label="About this chart">
          The current period uses the accent, the period before is grey and a
          target is dashed, so no meaning rests on color alone.
        </InfoTip>
        <Sparkline values={current} />
      </div>
      <TimeChart
        label="Example totals"
        points={months.map((label) => ({ key: label, label }))}
        series={[
          {
            key: 'previous',
            label: 'Previous period',
            tone: 'compare',
            kind,
            values: [10, 14, 12, 16, 20, 19],
          },
          {
            key: 'current',
            label: 'This period',
            tone: 'current',
            kind,
            values: current,
          },
          {
            key: 'target',
            label: 'Target',
            tone: 'target',
            kind: 'line',
            values: [20, 20, 20, 20, 20, 20],
          },
        ]}
        format={plain}
      />
      <div className="chart-examples">
        <BarList
          label="Example stages"
          items={[
            {
              key: 'a',
              label: 'First stage',
              share: 1,
              part: 0.2,
              value: '40',
            },
            {
              key: 'b',
              label: 'Second stage',
              share: 0.6,
              part: 0.3,
              value: '24',
            },
            {
              key: 'c',
              label: 'Third stage',
              share: 0.25,
              part: 0.2,
              value: '10',
            },
          ]}
        />
        <div>
          <p>30 done and 10 expected, with a goal of 36.</p>
          <ProgressBar
            label="30 done and 10 expected, with a goal of 36."
            parts={[
              { label: 'Done', value: 30, tone: 'current' },
              { label: 'Expected', value: 10, tone: 'expected' },
            ]}
            goal={36}
          />
        </div>
      </div>
    </GuideSection>
  );
}

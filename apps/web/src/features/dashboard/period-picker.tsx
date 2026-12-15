import { useState, type FormEvent } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import {
  Button,
  DateField,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SelectField,
} from '@crm/ui';
import {
  DASHBOARD_COMPARISONS,
  DASHBOARD_COMPARISON_LABELS,
  DASHBOARD_RANGES,
  DASHBOARD_RANGE_LABELS,
  dashboardComparisonSchema,
  dashboardQuerySchema,
  type DashboardQuery,
} from '@crm/contracts';
import { periodText } from './dashboard-format';
import type { DashboardSearch } from './dashboard-filters';

type Change = Pick<DashboardSearch, 'range' | 'from' | 'to' | 'compare'>;

export function PeriodPicker({
  query: { range, from, to, compare },
  locale,
  onChange,
}: {
  query: DashboardQuery;
  locale: string;
  onChange: (change: Change) => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<{ from?: string; to?: string }>({});
  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const dates = {
      range: 'custom' as const,
      from: String(form.get('from')),
      to: String(form.get('to')),
    };
    const result = dashboardQuerySchema.safeParse({
      ...dates,
      from: dates.from || undefined,
      to: dates.to || undefined,
    });
    if (!result.success) {
      setError(
        Object.fromEntries(
          result.error.issues.map(({ path, message }) => [path[0], message]),
        ),
      );
      return;
    }
    onChange(dates);
    setOpen(false);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setError({});
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="secondary">
          <CalendarDays size={16} aria-hidden="true" />
          <span className="sr-only">Period: </span>
          <span className="dash-period-label">
            {range === 'custom' && from && to
              ? periodText({ from, to }, locale)
              : DASHBOARD_RANGE_LABELS[range]}
          </span>
          <ChevronDown size={14} aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="dash-period" align="end" aria-label="Period">
        <div className="dash-presets" role="group" aria-label="Period">
          {DASHBOARD_RANGES.filter((value) => value !== 'custom').map(
            (value) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === range}
                onClick={() => {
                  onChange({ range: value });
                  setOpen(false);
                }}
              >
                {DASHBOARD_RANGE_LABELS[value]}
              </button>
            ),
          )}
        </div>
        <div className="dash-period-custom">
          <form onSubmit={apply} noValidate>
            <DateField
              label="From"
              name="from"
              defaultValue={from ?? ''}
              error={error.from}
            />
            <DateField
              label="To"
              name="to"
              defaultValue={to ?? ''}
              error={error.to}
            />
            <Button type="submit" variant="secondary">
              Use these dates
            </Button>
          </form>
          <SelectField
            label="Compare with"
            value={compare}
            options={DASHBOARD_COMPARISONS.map((value) => ({
              value,
              label: DASHBOARD_COMPARISON_LABELS[value],
            }))}
            onValueChange={(value) =>
              onChange({ compare: dashboardComparisonSchema.parse(value) })
            }
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

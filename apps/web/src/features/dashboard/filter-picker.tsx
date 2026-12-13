import { ListFilter, X } from 'lucide-react';
import {
  Button,
  ComboboxField,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SelectField,
} from '@crm/ui';
import {
  dashboardFilterSchema,
  type DashboardFilters,
  type DashboardOptions,
} from '@crm/contracts';
import type { DashboardSearch } from './dashboard-filters';

type FilterName = 'currency' | 'pipelineId' | 'teamId' | 'owner';
/** A filter with no value is removed from the address. */
export type FilterChange = {
  [Key in FilterName]?: DashboardSearch[Key] | undefined;
};
type Props = {
  filters: DashboardFilters;
  options: DashboardOptions | undefined;
  /** My work is always one's own, so it has no person or team. */
  personal: boolean;
  onChange: (change: FilterChange) => void;
};
const cleared: FilterChange = {
  currency: undefined,
  pipelineId: undefined,
  teamId: undefined,
  owner: undefined,
};
const named = (items: { id: string; name: string }[]) =>
  items.map(({ id, name }) => ({ value: id, label: name }));

function ownerName(owner: string, options: DashboardOptions | undefined) {
  if (owner === 'mine') return 'Me';
  if (owner === 'unassigned') return 'No owner';
  return options?.owners.find(({ id }) => id === owner)?.name ?? 'One member';
}

function activeFilters({ filters, options, personal }: Props) {
  const { currency, pipelineId, teamId, owner } = filters;
  const find = (items: { id: string; name: string }[] = [], id: string) =>
    items.find((item) => item.id === id)?.name ?? 'Selected';
  return [
    ...(currency
      ? [{ name: 'currency' as const, label: 'Currency', value: currency }]
      : []),
    ...(pipelineId
      ? [
          {
            name: 'pipelineId' as const,
            label: 'Pipeline',
            value: find(options?.pipelines, pipelineId),
          },
        ]
      : []),
    ...(teamId
      ? [
          {
            name: 'teamId' as const,
            label: 'Team',
            value: find(options?.teams, teamId),
          },
        ]
      : []),
    ...(owner && !personal
      ? [
          {
            name: 'owner' as const,
            label: 'Owner',
            value: ownerName(owner, options),
          },
        ]
      : []),
  ];
}

export function FilterPicker(props: Props) {
  const { filters, options, personal, onChange } = props;
  const count = activeFilters(props).length;
  const set = (name: FilterName) => (value: string) => {
    const result = dashboardFilterSchema.shape[name].safeParse(
      value || undefined,
    );
    if (result.success) onChange({ [name]: result.data });
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="secondary">
          <ListFilter size={16} aria-hidden="true" />
          Filters
          {count > 0 && (
            <span className="dash-count">
              {count}
              <span className="sr-only"> active</span>
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="dash-filters" align="end" aria-label="Filters">
        {options && options.currencies.length > 1 && (
          <SelectField
            label="Currency"
            hint="Amounts in different currencies are never added together."
            value={filters.currency ?? ''}
            placeholder={`Most used (${options.currency})`}
            options={options.currencies.map(({ code, deals }) => ({
              value: code,
              label: `${code}, ${deals} ${deals === 1 ? 'deal' : 'deals'}`,
            }))}
            onValueChange={set('currency')}
          />
        )}
        {options && options.pipelines.length > 1 && (
          <SelectField
            label="Pipeline"
            value={filters.pipelineId ?? ''}
            placeholder="All pipelines"
            options={named(options.pipelines)}
            onValueChange={set('pipelineId')}
          />
        )}
        {!personal && options && options.teams.length > 0 && (
          <ComboboxField
            label="Team"
            value={filters.teamId ?? ''}
            placeholder="All teams"
            clearLabel="All teams"
            searchPlaceholder="Search teams"
            options={named(options.teams)}
            onValueChange={set('teamId')}
          />
        )}
        {!personal && (
          <ComboboxField
            label="Owner"
            value={filters.owner ?? ''}
            selectedLabel={
              filters.owner ? ownerName(filters.owner, options) : undefined
            }
            placeholder="Everyone"
            clearLabel="Everyone"
            searchPlaceholder="Search members"
            options={[
              { value: 'mine', label: 'Me' },
              { value: 'unassigned', label: 'No owner' },
              ...named(options?.owners ?? []),
            ]}
            onValueChange={set('owner')}
          />
        )}
        {count > 0 && (
          <Button variant="ghost" size="sm" onClick={() => onChange(cleared)}>
            Clear all filters
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Every active filter stays visible, because it changes every number. */
export function ActiveFilters(props: Props) {
  const active = activeFilters(props);
  if (!active.length) return null;
  return (
    <ul className="dash-active" aria-label="Active filters">
      {active.map(({ name, label, value }) => (
        <li key={name}>
          <span>
            {label}: <strong>{value}</strong>
          </span>
          <button
            type="button"
            aria-label={`Remove ${label.toLowerCase()} filter`}
            onClick={() => props.onChange({ [name]: undefined })}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

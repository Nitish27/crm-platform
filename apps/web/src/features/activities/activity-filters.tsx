import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import {
  Button,
  FilterChip,
  Input,
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
  Segmented,
} from '@crm/ui';
import {
  ACTIVITY_OUTCOME_LABELS,
  CALL_OUTCOMES,
  MEETING_OUTCOMES,
  activityOutcomeSchema,
  activityRecordKindSchema,
  type ActivityCounts,
  type ActivityKind,
} from '@crm/contracts';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { membersOptions } from '../collaboration/queries';
import { KindMark } from './activity-kinds';
import { countText } from './activity-text';
import {
  activityPeriodSchema,
  type ActivitySearch,
  type ActivityViewMode,
} from './activity-search';

type Go = (next: {
  [Key in keyof ActivitySearch]?: ActivitySearch[Key] | undefined;
}) => void;

const typeChips: [ActivityKind, string][] = [
  ['CALL', 'Calls'],
  ['MEETING', 'Meetings'],
  ['NOTE', 'Notes'],
  ['TASK', 'Tasks'],
  ['FILE', 'Files'],
  ['TAG', 'Tags'],
];
const recordLabels = {
  lead: 'Leads',
  contact: 'Contacts',
  company: 'Companies',
  deal: 'Deals',
} as const;
const periodLabels = {
  today: 'Today',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
} as const;

/** The type chips with counts, shared by the page and record timelines. */
export function TypeChips({
  counts,
  type,
  locale,
  onChange,
}: {
  counts: ActivityCounts['counts'] | undefined;
  type: ActivityKind | undefined;
  locale: string;
  onChange: (type: ActivityKind | undefined) => void;
}) {
  const count = (key: keyof ActivityCounts['counts']) =>
    counts && countText(counts[key], locale);
  return (
    <div role="group" aria-label="Filter by type" className="activity-chips">
      <FilterChip
        pressed={!type}
        count={count('ALL')}
        onClick={() => onChange(undefined)}
      >
        All
      </FilterChip>
      {typeChips.map(([kind, label]) =>
        counts && !counts[kind] && type !== kind && kind === 'TAG' ? null : (
          <FilterChip
            key={kind}
            pressed={type === kind}
            count={count(kind)}
            onClick={() => onChange(type === kind ? undefined : kind)}
          >
            <KindMark kind={kind} size="sm" />
            {label}
          </FilterChip>
        ),
      )}
    </div>
  );
}

/** A menu of one choice, labelled with what is chosen. */
function ChoiceMenu<Value extends string>({
  label,
  value,
  current,
  children,
  onChange,
}: {
  label: string;
  value: Value | '';
  current: string;
  children: React.ReactNode;
  onChange: (value: Value | '') => void;
}) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button
          size="sm"
          variant="secondary"
          className="activity-filter"
          data-active={value !== ''}
          aria-label={`${label}: ${current}`}
        >
          {current}
          <ChevronDown size={14} aria-hidden="true" />
        </Button>
      </MenuTrigger>
      <MenuContent align="start">
        <MenuRadioGroup
          value={value}
          onValueChange={(next) => onChange(next as Value | '')}
        >
          {children}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

export function ActivityToolbar({
  context,
  search,
  counts,
  locale,
  input,
  setInput,
  go,
}: {
  context: CollaborationContext;
  search: ActivitySearch;
  counts: ActivityCounts['counts'] | undefined;
  locale: string;
  input: string;
  setInput: (value: string) => void;
  go: Go;
}) {
  const [open, setOpen] = useState(false);
  const seesPeople = context.access.permissions.includes('members.read');
  const members = useQuery({
    ...membersOptions(context, ''),
    enabled: seesPeople,
  });
  const people = (members.data?.members ?? []).filter(
    ({ id }) => id !== context.access.membershipId,
  );
  const person =
    search.people === 'me'
      ? 'Only mine'
      : search.people === 'automation'
        ? 'Automations'
        : search.people
          ? (people.find(({ id }) => id === search.people)?.user.name ??
            'One person')
          : 'Everyone';
  const active = [
    search.people,
    search.record,
    search.period,
    search.outcome,
  ].filter(Boolean).length;
  const view: ActivityViewMode = search.view ?? 'compact';
  return (
    <div className="activity-toolbar">
      <div className="activity-toolbar-row">
        <Input
          type="search"
          aria-label="Search activity"
          placeholder="Search activity"
          maxLength={100}
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <Button
          size="sm"
          variant="secondary"
          className="activity-filters-toggle"
          aria-expanded={open}
          aria-controls="activity-filter-menus"
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          Filters
          {active > 0 && (
            <span className="activity-filter-count">{active}</span>
          )}
        </Button>
        <Segmented
          label="View"
          className="activity-view"
          value={view}
          options={[
            { value: 'compact', label: 'Compact' },
            { value: 'detailed', label: 'Detailed' },
          ]}
          onValueChange={(next) =>
            go({ view: next === 'compact' ? undefined : next })
          }
        />
      </div>
      <div
        id="activity-filter-menus"
        className="activity-filter-menus"
        data-open={open}
      >
        <ChoiceMenu
          label="People"
          value={search.people ?? ''}
          current={person}
          onChange={(value) => go({ people: value || undefined })}
        >
          <MenuRadioItem value="">Everyone</MenuRadioItem>
          <MenuRadioItem value="me">Only mine</MenuRadioItem>
          {seesPeople && people.length > 0 && (
            <>
              <MenuSeparator />
              <MenuLabel>People</MenuLabel>
              {people.map(({ id, user }) => (
                <MenuRadioItem key={id} value={id}>
                  {user.name}
                </MenuRadioItem>
              ))}
            </>
          )}
          <MenuSeparator />
          <MenuRadioItem value="automation">Automations</MenuRadioItem>
        </ChoiceMenu>
        <ChoiceMenu
          label="Record type"
          value={search.record ?? ''}
          current={search.record ? recordLabels[search.record] : 'Any record'}
          onChange={(value) =>
            go({
              record: activityRecordKindSchema.safeParse(value).data,
            })
          }
        >
          <MenuRadioItem value="">Any record</MenuRadioItem>
          {activityRecordKindSchema.options.map((kind) => (
            <MenuRadioItem key={kind} value={kind}>
              {recordLabels[kind]}
            </MenuRadioItem>
          ))}
        </ChoiceMenu>
        <ChoiceMenu
          label="When"
          value={search.period ?? ''}
          current={search.period ? periodLabels[search.period] : 'Any time'}
          onChange={(value) =>
            go({ period: activityPeriodSchema.safeParse(value).data })
          }
        >
          <MenuRadioItem value="">Any time</MenuRadioItem>
          {(['today', '7d', '30d'] as const).map((period) => (
            <MenuRadioItem key={period} value={period}>
              {periodLabels[period]}
            </MenuRadioItem>
          ))}
        </ChoiceMenu>
        <ChoiceMenu
          label="Outcome"
          value={search.outcome ?? ''}
          current={
            search.outcome
              ? ACTIVITY_OUTCOME_LABELS[search.outcome]
              : 'Any outcome'
          }
          onChange={(value) =>
            go({ outcome: activityOutcomeSchema.safeParse(value).data })
          }
        >
          <MenuRadioItem value="">Any outcome</MenuRadioItem>
          <MenuSeparator />
          <MenuLabel>Calls</MenuLabel>
          {CALL_OUTCOMES.map((outcome) => (
            <MenuRadioItem key={outcome} value={outcome}>
              {ACTIVITY_OUTCOME_LABELS[outcome]}
            </MenuRadioItem>
          ))}
          <MenuSeparator />
          <MenuLabel>Meetings</MenuLabel>
          {MEETING_OUTCOMES.map((outcome) => (
            <MenuRadioItem key={outcome} value={outcome}>
              {ACTIVITY_OUTCOME_LABELS[outcome]}
            </MenuRadioItem>
          ))}
        </ChoiceMenu>
        {active > 0 && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              go({
                people: undefined,
                record: undefined,
                period: undefined,
                outcome: undefined,
              })
            }
          >
            Clear filters
          </Button>
        )}
      </div>
      <TypeChips
        counts={counts}
        type={search.type}
        locale={locale}
        onChange={(type) => go({ type })}
      />
    </div>
  );
}

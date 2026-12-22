import { useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowDownUp, ChevronDown, Plus, X } from 'lucide-react';
import {
  LEAD_STATUS_LABELS,
  OPEN_LEAD_STATUSES,
  isOpenLeadStatus,
  type LeadCounts,
  type LeadListView,
  type LeadQueue,
  type LeadSort,
  type LeadView,
} from '@crm/contracts';
import {
  Button,
  EmptyState,
  FilterChip,
  Input,
  Menu,
  MenuContent,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
  Segmented,
  Skeleton,
  StatusMessage,
} from '@crm/ui';
import { currentData } from '../../app/current-data';
import { useSearchInput } from '../../app/use-search-input';
import { ActivityForm } from '../activities/activity-form';
import { LogActivityDrawer } from '../activities/log-activity-drawer';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { LeadConversion } from '../crm/lead-conversion';
import { BulkDialog } from '../directory/bulk-dialog';
import { useRegionalFormat } from '../settings/use-regional-format';
import { DisqualifyDialog } from './disqualify-dialog';
import { LeadBoard } from './lead-board';
import { BULK_DISQUALIFY_ID, LeadBulkBar } from './lead-bulk-bar';
import { LeadDrawer } from './lead-drawer';
import { countText, inboxSummary, leadName } from './lead-format';
import { LeadList } from './lead-list';
import {
  parseLeadSearch,
  resolveLeadSearch,
  type LeadSearch,
} from './lead-search';
import { LeadSheet } from './lead-sheet';
import { leadCountsOptions, leadInboxOptions } from './leads-api';
import {
  LeadInboxContext,
  leadButtonId,
  useNow,
  type LeadInboxState,
} from './use-lead-inbox';
import { useLeadStatus } from './use-lead-status';
import './leads.css';

const ADD_ID = 'crm-add-lead';
const VIEWS = ['mine', 'unassigned', 'open', 'closed'] as const;
const VIEW_LABELS: Record<LeadListView, string> = {
  mine: 'My open leads',
  unassigned: 'Unassigned',
  open: 'All open',
  closed: 'Closed',
  all: 'All leads',
};
const QUEUE_LABELS: Record<LeadQueue, string> = {
  first_touch: 'Needs first touch',
  over_target: 'Over target',
  no_next_step: 'No next step',
  follow_up_due: 'Follow-up due',
};
const SORT_LABELS: Record<LeadSort, string> = {
  attention: 'Needs attention',
  newest: 'Newest',
  oldest: 'Oldest',
};
const EMPTY: Record<LeadListView, string> = {
  mine: 'No open leads are yours. New leads you add or are given appear here.',
  unassigned: 'No unassigned leads.',
  open: 'No open leads.',
  closed: 'No closed leads yet.',
  all: 'No leads yet.',
};
/** Leads waiting in New, and tasks, which need `activities.read`. */
const TASK_QUEUES: LeadQueue[] = ['no_next_step', 'follow_up_due'];

export function LeadsPage() {
  return (
    <CollaborationAccess permission="leads.read">
      {(context) => <Leads context={context} />}
    </CollaborationAccess>
  );
}

type Dialog =
  | { kind: 'add' }
  | { kind: 'disqualify'; leads: LeadView[]; returnFocus: string }
  | { kind: 'call' | 'task' | 'convert'; lead: LeadView }
  | { kind: 'assign'; leads: LeadView[] };

function Leads({ context }: { context: CollaborationContext }) {
  const navigate = useNavigate();
  const address = parseLeadSearch(useSearch({ strict: false }));
  const state = resolveLeadSearch(address);
  const { permissions } = context.access;
  const format = useRegionalFormat();
  const now = useNow();
  const { input, setInput, search } = useSearchInput();
  const status = useLeadStatus(context);
  const [dialog, setDialog] = useState<Dialog>();

  const readsActivities = permissions.includes('activities.read');
  const canUpdate = permissions.includes('leads.update');
  const queue =
    state.queue && (readsActivities || !TASK_QUEUES.includes(state.queue))
      ? state.queue
      : undefined;
  const board = state.layout === 'board' && state.view !== 'closed';
  const params = {
    q: search,
    view: state.view,
    sort: state.sort,
    queue,
    status: state.status,
  };

  // The selection belongs to what is on screen; another list starts empty.
  const scope = JSON.stringify(params);
  const [picked, setPicked] = useState<{
    scope: string;
    leads: Map<string, LeadView>;
  }>({ scope, leads: new Map() });
  const selected =
    picked.scope === scope ? picked.leads : new Map<string, LeadView>();
  const select = (change: (leads: Map<string, LeadView>) => void) => {
    const next = new Map(selected);
    change(next);
    setPicked({ scope, leads: next });
  };
  const clearSelection = () => setPicked({ scope, leads: new Map() });

  const inbox = useInfiniteQuery({
    ...leadInboxOptions(context, params),
    enabled: !board,
  });
  const pages = currentData(inbox)?.pages;
  const leads = pages?.flatMap((page) => page.leads) ?? [];
  const targetMinutes = pages?.[0]?.responseTargetMinutes;
  const counts = useQuery(
    leadCountsOptions(context, {
      q: search,
      view: state.view,
      status: state.status,
    }),
  );
  const shown = currentData(counts);
  const mine = currentData(
    useQuery(leadCountsOptions(context, { q: '', view: 'mine' })),
  );
  const summary =
    mine && targetMinutes !== undefined
      ? inboxSummary(mine, targetMinutes, format.locale)
      : null;

  const go = (next: {
    [Key in keyof LeadSearch]?: LeadSearch[Key] | undefined;
  }) =>
    void navigate({
      to: '.',
      // From the newest address, as two quick choices can share one drawing.
      search: (latest: object) => parseLeadSearch({ ...latest, ...next }),
      replace: true,
      resetScroll: false,
    });

  const inboxState: LeadInboxState = {
    context,
    now,
    targetMinutes: targetMinutes ?? 60,
    format,
    canUpdate,
    seesPeople: permissions.includes('members.read'),
    readsActivities,
    open: (lead) => go({ lead: lead.id }),
    move: (moved, to) => status.move(moved, to),
    disqualify: (moved, returnFocus) =>
      setDialog({ kind: 'disqualify', leads: moved, returnFocus }),
  };
  const filtered = Boolean(queue || state.status || search);
  const count = (value: number | undefined) =>
    value === undefined ? undefined : countText(value, format.locale);

  return (
    <LeadInboxContext value={inboxState}>
      <div className="lead-page">
        <header className="lead-header">
          <div>
            <h1 tabIndex={-1}>Leads</h1>
            {summary ? (
              <p>{summary}</p>
            ) : (
              !mine &&
              counts.isPending && <Skeleton className="lead-summary-loading" />
            )}
          </div>
          {permissions.includes('leads.create') && (
            <Button id={ADD_ID} onClick={() => setDialog({ kind: 'add' })}>
              <Plus size={16} aria-hidden="true" /> Add lead
            </Button>
          )}
        </header>

        <nav className="ui-tabs-list lead-views" aria-label="Lead views">
          {VIEWS.map((view) => (
            <Link
              key={view}
              className="ui-tab"
              to="."
              search={(latest: object) =>
                parseLeadSearch({
                  ...latest,
                  view,
                  queue: undefined,
                  lead: undefined,
                })
              }
              replace
              resetScroll={false}
              activeProps={{}}
              aria-current={view === state.view ? 'page' : undefined}
              data-state={view === state.view ? 'active' : 'inactive'}
            >
              {VIEW_LABELS[view]}
              {shown && (
                <>
                  {' '}
                  <span className="lead-view-count">
                    {count(shown.views[view])}
                  </span>
                </>
              )}
            </Link>
          ))}
        </nav>
        <div className="lead-views-menu">
          <Menu>
            <MenuTrigger asChild>
              <Button
                variant="secondary"
                aria-label={`View: ${VIEW_LABELS[state.view]}`}
              >
                {VIEW_LABELS[state.view]}
                <ChevronDown size={15} aria-hidden="true" />
              </Button>
            </MenuTrigger>
            <MenuContent align="start">
              {VIEWS.map((view) => (
                <MenuItem
                  key={view}
                  onSelect={() =>
                    go({ view, queue: undefined, lead: undefined })
                  }
                >
                  {VIEW_LABELS[view]}
                  {shown && ` ${count(shown.views[view])}`}
                </MenuItem>
              ))}
            </MenuContent>
          </Menu>
        </div>

        <div className="lead-toolbar">
          <Input
            type="search"
            aria-label="Search leads"
            placeholder="Search leads"
            maxLength={100}
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          {state.view !== 'closed' && (
            <QueueChips
              queue={queue}
              counts={shown?.queues}
              readsActivities={readsActivities}
              count={count}
              choose={(next) =>
                go({ queue: next === queue ? undefined : next })
              }
            />
          )}
          {state.status && (
            <FilterChip
              pressed
              aria-label={`Remove filter Status: ${LEAD_STATUS_LABELS[state.status]}`}
              onClick={() => go({ status: undefined })}
            >
              Status: {LEAD_STATUS_LABELS[state.status]}
              <X size={13} aria-hidden="true" />
            </FilterChip>
          )}
          <div className="lead-toolbar-end">
            <Menu>
              <MenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <ArrowDownUp size={15} aria-hidden="true" />
                  Sort: {SORT_LABELS[state.sort]}
                </Button>
              </MenuTrigger>
              <MenuContent align="end">
                <MenuRadioGroup
                  value={state.sort}
                  onValueChange={(sort) => go({ sort: sort as LeadSort })}
                >
                  {(Object.keys(SORT_LABELS) as LeadSort[]).map((sort) => (
                    <MenuRadioItem key={sort} value={sort}>
                      {SORT_LABELS[sort]}
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
              </MenuContent>
            </Menu>
            <Segmented
              label="Layout"
              value={board ? 'board' : 'list'}
              options={[
                { value: 'list', label: 'List' },
                {
                  value: 'board',
                  label: 'Board',
                  disabled: state.view === 'closed',
                },
              ]}
              onValueChange={(layout) => go({ layout })}
            />
          </div>
        </div>

        {!board && selected.size > 0 && (
          <LeadBulkBar
            selected={[...selected.values()]}
            number={format.number}
            canAssign={permissions.includes('crm.assign')}
            assign={() =>
              setDialog({ kind: 'assign', leads: [...selected.values()] })
            }
            move={(to) => {
              status.move([...selected.values()], to);
              clearSelection();
            }}
            disqualify={() =>
              setDialog({
                kind: 'disqualify',
                leads: [...selected.values()],
                returnFocus: BULK_DISQUALIFY_ID,
              })
            }
            clear={clearSelection}
          />
        )}

        {inbox.isError && !board && (
          <StatusMessage
            tone={pages ? 'warning' : 'error'}
            title={
              pages ? 'This list may be out of date' : 'Leads could not load'
            }
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void inbox.refetch()}
              >
                Try again
              </Button>
            }
          >
            {inbox.error.message}
          </StatusMessage>
        )}

        {board ? (
          <LeadBoard
            columns={
              state.status && isOpenLeadStatus(state.status)
                ? [state.status]
                : [...OPEN_LEAD_STATUSES]
            }
            params={{
              q: search,
              view: state.view,
              sort: state.sort,
              queue,
            }}
            counts={shown?.statuses}
          />
        ) : (
          (pages || inbox.isPending) && (
            <LeadList
              leads={leads}
              loading={inbox.isPending}
              selected={selected}
              toggle={(lead) =>
                select((next) => {
                  if (next.has(lead.id)) next.delete(lead.id);
                  else next.set(lead.id, lead);
                })
              }
              toggleAll={(shownLeads, on) =>
                select((next) => {
                  for (const lead of shownLeads)
                    if (on) next.set(lead.id, lead);
                    else next.delete(lead.id);
                })
              }
              more={
                inbox.hasNextPage
                  ? {
                      loading: inbox.isFetchingNextPage,
                      load: () => void inbox.fetchNextPage(),
                    }
                  : undefined
              }
              empty={
                <EmptyState
                  title={filtered ? 'Nothing matches' : VIEW_LABELS[state.view]}
                  action={
                    filtered ? (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setInput('');
                          go({ queue: undefined, status: undefined });
                        }}
                      >
                        Clear the filter
                      </Button>
                    ) : undefined
                  }
                >
                  {filtered
                    ? 'Clear the filter to see every lead in this view.'
                    : EMPTY[state.view]}
                </EmptyState>
              }
            />
          )
        )}

        {state.lead && !dialog && (
          <LeadSheet
            key={state.lead}
            id={state.lead}
            close={() => go({ lead: undefined })}
            actions={{
              logCall: (lead) => setDialog({ kind: 'call', lead }),
              addTask: (lead) => setDialog({ kind: 'task', lead }),
              convert: (lead) => setDialog({ kind: 'convert', lead }),
            }}
          />
        )}
      </div>

      {dialog?.kind === 'add' && (
        <LeadDrawer context={context} close={() => setDialog(undefined)} />
      )}
      {dialog?.kind === 'disqualify' && (
        <DisqualifyDialog
          context={context}
          leads={dialog.leads}
          returnFocus={dialog.returnFocus}
          close={() => {
            setDialog(undefined);
            clearSelection();
          }}
        />
      )}
      {dialog?.kind === 'call' && (
        <LogActivityDrawer
          context={context}
          kind="CALL"
          record={{
            kind: 'lead',
            id: dialog.lead.id,
            name: leadName(dialog.lead),
          }}
          returnFocus={leadButtonId(dialog.lead.id)}
          close={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === 'task' && (
        <ActivityForm
          context={context}
          kind="TASK"
          record={{ kind: 'lead', id: dialog.lead.id }}
          returnFocus={leadButtonId(dialog.lead.id)}
          close={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === 'convert' && (
        <LeadConversion
          context={context}
          lead={dialog.lead}
          close={() => setDialog(undefined)}
        />
      )}
      {dialog?.kind === 'assign' && (
        <BulkDialog
          context={context}
          kind="lead"
          actionType="assign"
          records={dialog.leads}
          close={() => setDialog(undefined)}
          applied={() => {
            setDialog(undefined);
            clearSelection();
          }}
        />
      )}
    </LeadInboxContext>
  );
}

function QueueChips({
  queue,
  counts,
  readsActivities,
  count,
  choose,
}: {
  queue: LeadQueue | undefined;
  counts: LeadCounts['queues'] | undefined;
  readsActivities: boolean;
  count: (value: number | undefined) => string | undefined;
  choose: (queue: LeadQueue) => void;
}) {
  const queues = (Object.keys(QUEUE_LABELS) as LeadQueue[]).filter(
    (item) => readsActivities || !TASK_QUEUES.includes(item),
  );
  return (
    <div role="group" aria-label="Filter leads" className="lead-chips">
      {queues.map((item) => (
        <FilterChip
          key={item}
          pressed={queue === item}
          count={count(counts?.[item])}
          onClick={() => choose(item)}
        >
          {QUEUE_LABELS[item]}
        </FilterChip>
      ))}
    </div>
  );
}

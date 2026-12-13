import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp } from 'lucide-react';
import {
  Button,
  InfoTip,
  Person,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@crm/ui';
import type { DashboardTeam } from '@crm/contracts';
import { teamOptions } from './dashboard-api';
import { amountFormat, countText, percentText } from './dashboard-format';
import { useDashboard } from './use-dashboard';
import { Empty, Widget, WidgetData } from './widget';

type Member = DashboardTeam['members'][number];
type Format = { amount: ReturnType<typeof amountFormat>; locale: string };
type Column = {
  key: string;
  label: string;
  sort: (member: Member) => number | null;
  show: (member: Member, format: Format) => string;
};
const SHOWN = 10;
const count = (value: number | null, { locale }: Format) =>
  value === null ? '—' : countText(locale, value);

const columns: Column[] = [
  {
    key: 'won',
    label: 'Won value',
    sort: ({ wonAmount }) => Number(wonAmount),
    show: ({ wonAmount }, { amount }) => amount.short(wonAmount),
  },
  {
    key: 'deals',
    label: 'Won deals',
    sort: ({ wonCount }) => wonCount,
    show: ({ wonCount }, format) => count(wonCount, format),
  },
  {
    key: 'rate',
    label: 'Win rate',
    sort: ({ winRate }) => winRate,
    show: ({ winRate, wonCount, lostCount }, { locale }) =>
      winRate === null
        ? '—'
        : `${percentText(winRate, locale)} of ${countText(locale, wonCount + lostCount)}`,
  },
  {
    key: 'open',
    label: 'Open value',
    sort: ({ openAmount }) => Number(openAmount),
    show: ({ openAmount }, { amount }) => amount.short(openAmount),
  },
  {
    key: 'leads',
    label: 'New leads',
    sort: ({ leads }) => leads,
    show: ({ leads }, format) => count(leads, format),
  },
  {
    key: 'done',
    label: 'Tasks done',
    sort: ({ tasksCompleted }) => tasksCompleted,
    show: ({ tasksCompleted }, format) => count(tasksCompleted, format),
  },
  {
    key: 'overdue',
    label: 'Overdue',
    sort: ({ overdueTasks }) => overdueTasks,
    show: ({ overdueTasks }, format) => count(overdueTasks, format),
  },
];

export function TeamWidget() {
  const { context, query, format, openRecords } = useDashboard();
  const team = useQuery(teamOptions(context, query));
  const [sort, setSort] = useState({ key: 'won', descending: true });
  const [all, setAll] = useState(false);
  return (
    <Widget
      id="team"
      title="Team results"
      info={
        <InfoTip label="How team results are counted">
          Each deal and lead counts for its current owner, and each task for its
          assignee. Members work different territories and numbers of deals, so
          this is not a ranking. A win rate shows how many closed deals it is
          based on.
        </InfoTip>
      }
    >
      <WidgetData query={team} loading="team results" height={360}>
        {({ members, currency, truncated }) => {
          const amount = amountFormat(format.locale, currency);
          const column = columns.find(({ key }) => key === sort.key);
          const sorted = [...members].sort((a, b) => {
            const order = column
              ? (column.sort(a) ?? -1) - (column.sort(b) ?? -1)
              : a.name.localeCompare(b.name);
            return (
              (sort.descending ? -order : order) || a.name.localeCompare(b.name)
            );
          });
          if (!sorted.length)
            return <Empty>No members match these filters.</Empty>;
          const heading = (key: string, label: string, first: boolean) => {
            const active = sort.key === key;
            const Icon = sort.descending ? ArrowDown : ArrowUp;
            return (
              <TableHead
                key={key}
                align={first ? 'start' : 'end'}
                aria-sort={
                  active
                    ? sort.descending
                      ? 'descending'
                      : 'ascending'
                    : 'none'
                }
              >
                <button
                  type="button"
                  className="dash-sort"
                  onClick={() =>
                    setSort({
                      key,
                      descending: active ? !sort.descending : !first,
                    })
                  }
                >
                  {label}
                  {active && <Icon size={13} aria-hidden="true" />}
                </button>
              </TableHead>
            );
          };
          return (
            <>
              <TableContainer
                flush
                label="Team results"
                className="dash-table dash-team"
              >
                <Table>
                  <TableCaption>Team results</TableCaption>
                  <TableHeader>
                    <TableRow>
                      {heading('name', 'Member', true)}
                      {columns.map(({ key, label }) =>
                        heading(key, label, false),
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sorted.slice(0, all ? undefined : SHOWN).map((member) => (
                      <TableRow key={member.id}>
                        <TableHead scope="row">
                          <Person name={member.name} detail={member.role} />
                        </TableHead>
                        {columns.map(({ key, show }) => {
                          const text = show(member, {
                            amount,
                            locale: format.locale,
                          });
                          const set =
                            key === 'won' && member.wonCount
                              ? 'won'
                              : key === 'open' && member.openCount
                                ? 'open'
                                : null;
                          return (
                            <TableCell
                              key={key}
                              align="end"
                              data-late={
                                key === 'overdue' &&
                                Boolean(member.overdueTasks)
                              }
                            >
                              {set ? (
                                <button
                                  type="button"
                                  className="dash-link"
                                  aria-label={`${text}, open ${set} deals of ${member.name}`}
                                  onClick={() =>
                                    openRecords({
                                      set,
                                      owner: member.id,
                                      title: `${set === 'won' ? 'Won' : 'Open'} deals of ${member.name}`,
                                    })
                                  }
                                >
                                  {text}
                                </button>
                              ) : (
                                text
                              )}
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {sorted.length > SHOWN && (
                <div className="dash-footer">
                  <p>
                    {all
                      ? `All ${sorted.length} members`
                      : `Showing ${SHOWN} of ${sorted.length} members`}
                  </p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setAll((shown) => !shown)}
                  >
                    {all ? 'Show fewer' : 'Show all'}
                  </Button>
                </div>
              )}
              {truncated && (
                <p className="dash-note">
                  Only the first {members.length} members by name are loaded.
                  Choose a team to see the others.
                </p>
              )}
            </>
          );
        }}
      </WidgetData>
    </Widget>
  );
}

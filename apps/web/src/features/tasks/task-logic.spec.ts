import { describe, expect, it } from 'vitest';
import type { ActivityView, PermissionKey } from '@crm/contracts';
import { dueText, dueTone, summaryText } from './task-format';
import {
  applyPatch,
  groupKeyOf,
  matchesView,
  reversePatch,
  taskGroups,
} from './task-groups';
import { parseTaskSearch, resolveTaskView } from './task-search';

const today = '2026-12-14';
const at = '2026-12-01T00:00:00.000Z';
const me = '00000000-0000-4000-8000-000000000003';
const sofia = { id: '00000000-0000-4000-8000-000000000005', name: 'Sofia' };
const everything: PermissionKey[] = [
  'activities.read',
  'activities.write',
  'members.read',
  'crm.assign',
];
const task: ActivityView = {
  id: '00000000-0000-4000-8000-000000000009',
  kind: 'TASK',
  title: 'Send proposal',
  body: 'Use the two-year price.',
  dueDate: '2026-12-07',
  completedAt: null,
  status: 'WAITING',
  priority: 'HIGH',
  assignee: { id: me, name: 'Alex Morgan' },
  record: { kind: 'contact', id: me, name: 'Priya Novak' },
  file: null,
  author: null,
  source: 'MEMBER',
  occurredAt: at,
  outcome: null,
  direction: null,
  durationMinutes: null,
  pinned: false,
  revision: 0,
  createdAt: at,
  updatedAt: at,
};
const view = (search: Record<string, unknown> = {}) =>
  resolveTaskView(parseTaskSearch(search), everything);
const groups = (search: Record<string, unknown> = {}, people = [sofia]) =>
  taskGroups({ view: view(search), today, me, people });

describe('task address', () => {
  it('keeps what the page understands and ignores the rest', () => {
    expect(
      parseTaskSearch({ layout: 'list', group: 'due', show: 'x', task: '1' }),
    ).toEqual({ layout: 'list', group: 'due' });
    expect(view()).toEqual({ layout: 'board', scope: 'mine', group: 'status' });
  });
  it('groups by assignee only for everyone, and only for those who see members', () => {
    const search = { scope: 'all', group: 'assignee' } as const;
    expect(view(search).group).toBe('assignee');
    expect(view({ group: 'assignee' }).group).toBe('status');
    expect(resolveTaskView(search, ['activities.read']).group).toBe('status');
  });
});

describe('task groups', () => {
  it('asks the server for exactly one column of the board', () => {
    const [todo, , , done] = groups({ show: 'high' });
    expect(todo?.filter).toEqual({
      mine: true,
      taskStatus: 'TODO',
      priority: 'HIGH',
      sort: 'due',
    });
    // Filters are about open work, so nothing finished can match one.
    expect(done?.filter).toBeNull();
    expect(groups()[3]?.filter).toEqual({
      mine: true,
      taskStatus: 'DONE',
      completedDays: 14,
      sort: 'completed',
    });
  });
  it('leaves out due columns that cannot match the filter', () => {
    expect(
      groups({ group: 'due', show: 'today' }).map(({ key, filter }) => [
        key,
        Boolean(filter),
      ]),
    ).toEqual([
      ['overdue', false],
      ['today', true],
      ['next7', false],
      ['later', false],
      ['none', false],
    ]);
  });
  it('gives each due column a real date and never makes a task overdue', () => {
    const drops = groups({ group: 'due' }).map(({ patch }) => patch);
    expect(drops).toEqual([
      null,
      { dueDate: '2026-12-14' },
      { dueDate: '2026-12-15' },
      { dueDate: '2026-12-22' },
      { dueDate: null },
    ]);
    for (const { key, patch } of groups({ group: 'due' }))
      if (patch)
        expect(groupKeyOf(applyPatch(task, patch), 'due', today)).toBe(key);
  });
  it('puts me first and the unassigned last', () => {
    const list = taskGroups({
      view: view({ scope: 'all', group: 'assignee' }),
      today,
      me,
      people: [sofia, { id: me, name: 'Alex Morgan' }],
    });
    expect(list.map(({ title }) => title)).toEqual([
      'Alex Morgan (you)',
      'Sofia',
      'Unassigned',
    ]);
    expect(list[2]?.filter).toMatchObject({
      assignee: 'unassigned',
      taskState: 'open',
    });
  });
  it('drops finished tasks from groups that hold open work', () => {
    const done = applyPatch(task, { status: 'DONE' });
    expect(groupKeyOf(done, 'status', today)).toBe('DONE');
    expect(groupKeyOf(done, 'due', today)).toBeNull();
    expect(groupKeyOf(done, 'assignee', today)).toBeNull();
  });
});

describe('task changes', () => {
  it('undoes a change with the value the task had', () => {
    expect(reversePatch(task, { status: 'DONE' })).toEqual({
      status: 'WAITING',
    });
    expect(reversePatch(task, { dueDate: null })).toEqual({
      dueDate: '2026-12-07',
    });
    expect(reversePatch(task, { assignee: null })).toEqual({
      assignee: task.assignee,
    });
    const done = applyPatch(task, { status: 'DONE' });
    expect(reversePatch(done, { completed: false })).toEqual({
      status: 'DONE',
    });
  });
  it('knows when a changed task leaves the view', () => {
    expect(matchesView(task, view({ show: 'overdue' }), '', today, me)).toBe(
      true,
    );
    const moved = applyPatch(task, { dueDate: today });
    expect(matchesView(moved, view({ show: 'overdue' }), '', today, me)).toBe(
      false,
    );
    const theirs = applyPatch(task, { assignee: sofia });
    expect(matchesView(theirs, view(), '', today, me)).toBe(false);
    expect(matchesView(task, view(), 'TWO-YEAR', today, me)).toBe(true);
    expect(matchesView(task, view(), 'invoice', today, me)).toBe(false);
  });
});

describe('task wording', () => {
  const text = (dueDate: string | null, status = task.status) =>
    dueText({ dueDate, status }, today, 'en-US');
  it('says how late or how soon a task is due', () => {
    expect(text('2026-12-07')).toBe('Dec 7, 7 days late');
    expect(text('2026-12-13')).toBe('Dec 13, 1 day late');
    expect(text('2026-12-14')).toBe('Today');
    expect(text('2026-12-15')).toBe('Tomorrow');
    expect(text('2026-12-17')).toBe('Thu, Dec 17');
    expect(text('2026-12-30')).toBe('Dec 30');
    expect(text('2027-01-30')).toBe('Jan 30, 2027');
    expect(text(null)).toBeNull();
  });
  it('never calls a finished task late', () => {
    expect(text('2026-12-07', 'DONE')).toBe('Dec 7');
    expect(dueTone({ dueDate: '2026-12-07', status: 'DONE' }, today)).toBe(
      'neutral',
    );
    expect(dueTone(task, today)).toBe('error');
  });
  it('sums up the day in one sentence', () => {
    const counts = { open: 11, overdue: 3, today: 1, high: 0 };
    expect(summaryText(counts, 'en-US')).toBe(
      '3 overdue and 1 due today. 11 open tasks.',
    );
    expect(summaryText({ ...counts, overdue: 0, today: 0 }, 'en-US')).toBe(
      'Nothing is due today. 11 open tasks.',
    );
    expect(
      summaryText({ open: 0, overdue: 0, today: 0, high: 0 }, 'en-US'),
    ).toBe('No open tasks.');
  });
});

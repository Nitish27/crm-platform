import { describe, expect, it } from 'vitest';
import type { ActivityView } from '@crm/contracts';
import {
  activitySentence,
  countText,
  durationText,
  loggedLater,
  outcomeTone,
} from './activity-text';

const at = '2026-12-16T10:00:00.000Z';
const base: ActivityView = {
  id: '00000000-0000-4000-8000-000000000001',
  kind: 'CALL',
  title: 'Pricing walkthrough',
  body: '',
  dueDate: null,
  completedAt: null,
  status: null,
  priority: null,
  assignee: null,
  record: {
    kind: 'company',
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Helios',
  },
  file: null,
  author: { membershipId: null, name: 'Maya Chen' },
  source: 'MEMBER',
  occurredAt: at,
  outcome: 'CONNECTED',
  direction: 'OUTBOUND',
  durationMinutes: 12,
  pinned: false,
  revision: 0,
  createdAt: at,
  updatedAt: at,
};

describe('activity text', () => {
  it('describes what each entry did', () => {
    expect(activitySentence(base)).toBe('logged a call');
    expect(activitySentence({ ...base, kind: 'MEETING' })).toBe(
      'logged a meeting',
    );
    expect(activitySentence({ ...base, kind: 'NOTE' })).toBe('added a note');
    expect(activitySentence({ ...base, kind: 'FILE' })).toBe('uploaded a file');
    expect(activitySentence({ ...base, kind: 'TAG' })).toBe('added a tag');
    expect(activitySentence({ ...base, kind: 'TASK' })).toBe('created a task');
    expect(activitySentence({ ...base, kind: 'TASK', completedAt: at })).toBe(
      'completed a task',
    );
  });

  it('colours outcomes by how they went', () => {
    expect(outcomeTone('CONNECTED')).toBe('success');
    expect(outcomeTone('HELD')).toBe('success');
    expect(outcomeTone('LEFT_VOICEMAIL')).toBe('warning');
    expect(outcomeTone('RESCHEDULED')).toBe('warning');
    expect(outcomeTone('NO_SHOW')).toBe('error');
    expect(outcomeTone('CANCELLED')).toBe('error');
    expect(outcomeTone('WRONG_NUMBER')).toBe('error');
    expect(outcomeTone('NO_ANSWER')).toBe('neutral');
    expect(outcomeTone('BUSY')).toBe('neutral');
  });

  it('caps counts at 1,000+', () => {
    expect(countText(1001, 'en')).toBe('1,000+');
    expect(countText(1000, 'en')).toBe('1,000');
    expect(countText(7, 'en')).toBe('7');
  });

  it('notices entries logged after they happened', () => {
    expect(loggedLater(base)).toBe(false);
    expect(
      loggedLater({ ...base, occurredAt: '2026-12-16T09:59:30.000Z' }),
    ).toBe(false);
    expect(
      loggedLater({ ...base, occurredAt: '2026-12-15T16:00:00.000Z' }),
    ).toBe(true);
  });

  it('writes lengths in minutes and hours', () => {
    expect(durationText(0)).toBe('Under a minute');
    expect(durationText(12)).toBe('12 min');
    expect(durationText(60)).toBe('1 hr');
    expect(durationText(95)).toBe('1 hr 35 min');
  });
});

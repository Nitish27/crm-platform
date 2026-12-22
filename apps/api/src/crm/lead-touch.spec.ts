import { statusAfterActivity } from './lead-touch.js';

const call = (
  outcome:
    'CONNECTED' | 'NO_ANSWER' | 'LEFT_VOICEMAIL' | 'BUSY' | 'WRONG_NUMBER',
  source: 'MEMBER' | 'AUTOMATION' = 'MEMBER',
) => ({ kind: 'CALL' as const, outcome, source });
const meeting = (
  outcome: 'HELD' | 'NO_SHOW' | 'RESCHEDULED' | 'CANCELLED',
) => ({
  kind: 'MEETING' as const,
  outcome,
  source: 'MEMBER' as const,
});

describe('lead status after a logged call or meeting', () => {
  it('moves New to Attempting after an unanswered call', () => {
    expect(statusAfterActivity('NEW', call('NO_ANSWER'))).toBe('ATTEMPTING');
    expect(statusAfterActivity('NEW', call('LEFT_VOICEMAIL'))).toBe(
      'ATTEMPTING',
    );
    expect(statusAfterActivity('NEW', call('BUSY'))).toBe('ATTEMPTING');
    expect(statusAfterActivity('NEW', meeting('NO_SHOW'))).toBe('ATTEMPTING');
    expect(statusAfterActivity('ATTEMPTING', call('NO_ANSWER'))).toBeNull();
  });

  it('moves to Connected after a connected call or held meeting', () => {
    expect(statusAfterActivity('NEW', call('CONNECTED'))).toBe('CONNECTED');
    expect(statusAfterActivity('ATTEMPTING', call('CONNECTED'))).toBe(
      'CONNECTED',
    );
    expect(statusAfterActivity('NEW', meeting('HELD'))).toBe('CONNECTED');
    expect(statusAfterActivity('ATTEMPTING', meeting('HELD'))).toBe(
      'CONNECTED',
    );
    expect(statusAfterActivity('CONNECTED', call('CONNECTED'))).toBeNull();
  });

  it('ignores wrong numbers, automation and closed or qualified leads', () => {
    expect(statusAfterActivity('NEW', call('WRONG_NUMBER'))).toBeNull();
    expect(
      statusAfterActivity('NEW', call('CONNECTED', 'AUTOMATION')),
    ).toBeNull();
    expect(statusAfterActivity('QUALIFIED', call('CONNECTED'))).toBeNull();
    expect(statusAfterActivity('DISQUALIFIED', call('CONNECTED'))).toBeNull();
    expect(statusAfterActivity('CONVERTED', meeting('HELD'))).toBeNull();
    expect(
      statusAfterActivity('NEW', {
        kind: 'NOTE',
        outcome: null,
        source: 'MEMBER',
      }),
    ).toBeNull();
  });

  it('never moves a lead back', () => {
    expect(statusAfterActivity('CONNECTED', call('NO_ANSWER'))).toBeNull();
    expect(statusAfterActivity('CONNECTED', meeting('CANCELLED'))).toBeNull();
    expect(statusAfterActivity('QUALIFIED', call('NO_ANSWER'))).toBeNull();
  });
});

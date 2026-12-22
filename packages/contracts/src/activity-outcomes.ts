/** Outcomes a logged call or meeting can record. Leads read them as well. */
export const CALL_OUTCOMES = [
  'CONNECTED',
  'LEFT_VOICEMAIL',
  'NO_ANSWER',
  'BUSY',
  'WRONG_NUMBER',
] as const;
export const MEETING_OUTCOMES = [
  'HELD',
  'NO_SHOW',
  'RESCHEDULED',
  'CANCELLED',
] as const;

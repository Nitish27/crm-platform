import type { LeadStatus, OpenLeadStatus } from '@crm/contracts';
import type { BadgeTone } from '@crm/ui';

export const LEAD_STATUS_TONES: Record<LeadStatus, BadgeTone> = {
  NEW: 'info',
  ATTEMPTING: 'warning',
  CONNECTED: 'accent',
  QUALIFIED: 'success',
  DISQUALIFIED: 'neutral',
  CONVERTED: 'success',
};

/** What to find out at each open stage. */
export const LEAD_GUIDANCE: Record<
  OpenLeadStatus,
  { title: string; points: string[] }
> = {
  NEW: {
    title: 'At New: reach them while they are still interested',
    points: [
      'Call or email within the response target.',
      'Check whether they are already in your CRM.',
      'Log the attempt, even if no one answers.',
    ],
  },
  ATTEMPTING: {
    title: 'At Attempting: keep trying, a few different ways',
    points: [
      'Try another channel or time of day.',
      'Leave a short message that says why you are calling.',
      'Set a task for the next attempt.',
    ],
  },
  CONNECTED: {
    title: 'At Connected: find out if there is a real need',
    points: [
      'What problem are they solving, and by when?',
      'Who else decides, and who signs?',
      'Is there a budget, or a way to get one?',
    ],
  },
  QUALIFIED: {
    title: 'At Qualified: hand it to a deal',
    points: [
      'Agree the next meeting before you convert.',
      'Convert to a contact and a deal.',
      'Note what you learned so the deal starts with it.',
    ],
  },
};

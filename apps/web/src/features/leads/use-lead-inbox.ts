import { createContext, use, useEffect, useState } from 'react';
import type { LeadView, OpenLeadStatus } from '@crm/contracts';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import type { useRegionalFormat } from '../settings/use-regional-format';

/** What the list, board and preview share on the Leads page. */
export type LeadInboxState = {
  context: CollaborationContext;
  now: Date;
  targetMinutes: number;
  format: ReturnType<typeof useRegionalFormat>;
  canUpdate: boolean;
  seesPeople: boolean;
  readsActivities: boolean;
  open: (lead: LeadView) => void;
  move: (leads: LeadView[], to: OpenLeadStatus) => void;
  disqualify: (leads: LeadView[], returnFocus: string) => void;
};

export const LeadInboxContext = createContext<LeadInboxState | null>(null);

export function useLeadInbox(): LeadInboxState {
  const state = use(LeadInboxContext);
  if (!state) throw new Error('useLeadInbox needs a LeadInboxContext');
  return state;
}

/** The button that opens a lead; focus returns to it when the preview closes. */
export const leadButtonId = (id: string) => `lead-open-${id}`;

/** The current time, refreshed every minute so waits keep counting. */
export function useNow(every = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

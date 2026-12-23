import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Phone } from 'lucide-react';
import {
  isOpenLeadStatus,
  type LeadView,
  type OpenLeadStatus,
} from '@crm/contracts';
import { Button } from '@crm/ui';
import { zonedDay } from '../activities/activity-time';
import { LogActivityDrawer } from '../activities/log-activity-drawer';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { LeadConversion } from '../crm/lead-conversion';
import { useRegionalFormat } from '../settings/use-regional-format';
import { DisqualifyDialog } from './disqualify-dialog';
import { leadName, waitText } from './lead-format';
import { LEAD_GUIDANCE } from './lead-stage';
import { LeadStatusPath } from './lead-status';
import { useNow } from './use-lead-inbox';
import { useLeadStatus } from './use-lead-status';
import './leads.css';

const LOG_CALL_ID = 'lead-log-call';
const DISQUALIFY_ID = 'lead-disqualify';
const DAY_MINUTES = 24 * 60;
const minutesBetween = (from: string, to: number) =>
  (to - Date.parse(from)) / 60_000;
/** A duration of any length: past a week it stays in days. */
const duration = (minutes: number) =>
  waitText(minutes) ?? `${Math.floor(minutes / DAY_MINUTES)} d`;

/**
 * The top of a lead's page: who they are, what is known, what to do next,
 * and where the lead stands. `more` holds the record's own actions.
 */
export function LeadHeader({
  context,
  lead,
  more,
}: {
  context: CollaborationContext;
  lead: LeadView;
  more?: ReactNode;
}) {
  const format = useRegionalFormat();
  const now = useNow();
  const status = useLeadStatus(context);
  const [dialog, setDialog] = useState<'call' | 'disqualify' | 'convert'>();
  const heading = useRef<HTMLHeadingElement>(null);
  // A move can remove the button that had focus; keep focus on the page.
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus();
  }, [lead.status]);
  const { permissions } = context.access;
  const canUpdate = permissions.includes('leads.update');
  const logs = permissions.includes('activities.write');
  const canConvert =
    lead.status === 'QUALIFIED' &&
    permissions.includes('leads.convert') &&
    permissions.includes('contacts.create');
  const open = isOpenLeadStatus(lead.status);
  const name = leadName(lead);
  const day = (value: string) =>
    format.day(value, { month: 'short', day: 'numeric', year: 'numeric' });

  const facts = [
    permissions.includes('members.read') &&
      (lead.owner ? `Owner ${lead.owner.name}` : 'Unassigned'),
    `Added ${day(zonedDay(lead.createdAt, format.timeZone))}`,
    lead.firstTouchAt
      ? `First response ${duration(minutesBetween(lead.createdAt, Date.parse(lead.firstTouchAt)))}`
      : lead.status === 'NEW' &&
        `Waiting ${duration(minutesBetween(lead.createdAt, now.getTime()))}`,
    lead.source && `Source ${lead.source}`,
    lead.score && `Score ${lead.score.value}`,
  ].filter(Boolean);

  return (
    <>
      <header className="page-header lead-record-header">
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {name}
          </h1>
          <p className="page-description">
            {[lead.title, lead.companyName].filter(Boolean).join(' · ') ||
              'No job title or company yet.'}
          </p>
          <p className="lead-facts">{facts.join(' · ')}</p>
        </div>
        <div className="page-actions">
          {canConvert && (
            <Button id="crm-convert-lead" onClick={() => setDialog('convert')}>
              Convert lead
            </Button>
          )}
          {logs && open && (
            <Button
              id={LOG_CALL_ID}
              variant={canConvert ? 'secondary' : 'default'}
              onClick={() => setDialog('call')}
            >
              <Phone size={15} aria-hidden="true" />
              Log call
            </Button>
          )}
          {canUpdate && open && lead.status !== 'QUALIFIED' && (
            <Button
              variant="secondary"
              disabled={status.pending}
              onClick={() => status.move([lead], 'QUALIFIED')}
            >
              Mark qualified
            </Button>
          )}
          {canUpdate && open && (
            <Button
              id={DISQUALIFY_ID}
              variant="secondary"
              onClick={() => setDialog('disqualify')}
            >
              Disqualify
            </Button>
          )}
          {more}
        </div>
      </header>
      {lead.status === 'DISQUALIFIED' ? (
        <DisqualifiedBanner
          lead={lead}
          day={day}
          reopen={
            canUpdate
              ? {
                  pending: status.pending,
                  run: () => status.move([lead], 'NEW'),
                }
              : undefined
          }
        />
      ) : (
        <section className="lead-stage" aria-label="Lead progress">
          <LeadStatusPath status={lead.status} size="full" />
          {isOpenLeadStatus(lead.status) && <Guidance status={lead.status} />}
        </section>
      )}
      {dialog === 'call' && (
        <LogActivityDrawer
          context={context}
          kind="CALL"
          record={{ kind: 'lead', id: lead.id, name }}
          returnFocus={LOG_CALL_ID}
          close={() => setDialog(undefined)}
        />
      )}
      {dialog === 'disqualify' && (
        <DisqualifyDialog
          context={context}
          leads={[lead]}
          returnFocus={DISQUALIFY_ID}
          close={() => setDialog(undefined)}
        />
      )}
      {dialog === 'convert' && (
        <LeadConversion
          context={context}
          lead={lead}
          close={() => setDialog(undefined)}
        />
      )}
    </>
  );
}

/** Fixed advice for the step the lead is on. */
function Guidance({ status }: { status: OpenLeadStatus }) {
  const heading = useId();
  const guide = LEAD_GUIDANCE[status];
  return (
    <section className="lead-guidance" aria-labelledby={heading}>
      <h2 id={heading}>{guide.title}</h2>
      <ul>
        {guide.points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </section>
  );
}

/** Why the lead was set aside, and when it comes back. */
function DisqualifiedBanner({
  lead,
  day,
  reopen,
}: {
  lead: LeadView;
  day: (value: string) => string;
  reopen: { pending: boolean; run: () => void } | undefined;
}) {
  const heading = useId();
  const reason = lead.disqualification?.reason?.name ?? 'No reason recorded';
  const note = lead.disqualification?.note;
  const reopenOn = lead.disqualification?.reopenOn;
  return (
    <section className="lead-banner" aria-labelledby={heading}>
      <div>
        <h2 id={heading}>Disqualified: {reason}</h2>
        {note && <p className="lead-banner-note">{note}</p>}
        {reopenOn && <p className="lead-muted">Reopens {day(reopenOn)}</p>}
      </div>
      {reopen && (
        <Button
          variant="secondary"
          disabled={reopen.pending}
          onClick={reopen.run}
        >
          Reopen now
        </Button>
      )}
    </section>
  );
}

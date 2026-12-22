import { ArrowRightLeft } from 'lucide-react';
import {
  LEAD_STATUS_LABELS,
  OPEN_LEAD_STATUSES,
  isOpenLeadStatus,
  type LeadView,
} from '@crm/contracts';
import {
  Badge,
  Button,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
} from '@crm/ui';
import { zonedDay } from '../activities/activity-time';
import { isOverTarget, lastTouchText, leadName, waitText } from './lead-format';
import { leadButtonId, useLeadInbox } from './use-lead-inbox';

type Props = { lead: LeadView };

export function LeadOpen({ lead }: Props) {
  const { open } = useLeadInbox();
  return (
    <button
      type="button"
      id={leadButtonId(lead.id)}
      className="lead-name"
      onClick={() => open(lead)}
    >
      {leadName(lead)}
    </button>
  );
}

/** Job title and company, when either is known. */
export function LeadSubline({ lead }: Props) {
  const text = [lead.title, lead.companyName].filter(Boolean).join(' · ');
  return text ? <span className="lead-subline">{text}</span> : null;
}

/** How long a New lead has waited, or the latest call or meeting. */
export function LeadWait({ lead }: Props) {
  const { now, targetMinutes, format } = useLeadInbox();
  // Instants become the member's calendar day; dates stay as they are.
  const day = (value: string) =>
    format.day(value.length > 10 ? zonedDay(value, format.timeZone) : value, {
      month: 'short',
      day: 'numeric',
    });
  if (lead.status === 'NEW') {
    const minutes = (now.getTime() - Date.parse(lead.createdAt)) / 60_000;
    const wait = waitText(minutes);
    return (
      <span className="lead-wait">
        <span>{wait ? `Waiting ${wait}` : `Added ${day(lead.createdAt)}`}</span>
        {isOverTarget(lead, now, targetMinutes) && (
          <Badge tone="warning">Over target</Badge>
        )}
      </span>
    );
  }
  if (lead.status === 'DISQUALIFIED')
    return (
      <span className="lead-wait">
        <span>
          {lead.disqualification?.reason?.name ?? 'No reason recorded'}
        </span>
        {lead.disqualification?.reopenOn && (
          <span className="lead-muted">
            Reopens {day(lead.disqualification.reopenOn)}
          </span>
        )}
      </span>
    );
  if (lead.status === 'CONVERTED')
    return (
      <span className="lead-wait lead-muted">
        Converted{lead.convertedAt ? ` ${day(lead.convertedAt)}` : ''}
      </span>
    );
  return lead.lastTouch ? (
    <span className="lead-wait">
      <span>{lastTouchText(lead.lastTouch)}</span>
      <time className="lead-muted" dateTime={lead.lastTouch.occurredAt}>
        {format.date(lead.lastTouch.occurredAt)}
      </time>
    </span>
  ) : (
    <span className="lead-wait lead-muted">No calls or meetings yet</span>
  );
}

/** The open task due soonest; past New without one, "No next step". */
export function LeadNextStep({ lead }: Props) {
  const { readsActivities, format } = useLeadInbox();
  if (!readsActivities || !isOpenLeadStatus(lead.status)) return null;
  if (lead.nextTask)
    return (
      <span className="lead-next">
        <span>{lead.nextTask.title}</span>
        {lead.nextTask.dueDate && (
          <time className="lead-muted" dateTime={lead.nextTask.dueDate}>
            Due{' '}
            {format.day(lead.nextTask.dueDate, {
              month: 'short',
              day: 'numeric',
            })}
          </time>
        )}
      </span>
    );
  return lead.status === 'NEW' ? null : (
    <span className="lead-next lead-missing">No next step</span>
  );
}

export function LeadOwner({ lead }: Props) {
  return lead.owner ? (
    <span>{lead.owner.name}</span>
  ) : (
    <span className="lead-muted">Unassigned</span>
  );
}

/** Every move dragging can make, for keyboards and touch. */
export function LeadMove({ lead }: Props) {
  const { canUpdate, move, disqualify } = useLeadInbox();
  if (!canUpdate || !isOpenLeadStatus(lead.status)) return null;
  const name = leadName(lead);
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          className="lead-move"
          aria-label={`Move ${name}`}
          title="Move"
        >
          <ArrowRightLeft size={14} aria-hidden="true" />
          <span>Move</span>
        </Button>
      </MenuTrigger>
      <MenuContent align="end">
        <MenuLabel>Move to</MenuLabel>
        {OPEN_LEAD_STATUSES.filter((status) => status !== lead.status).map(
          (status) => (
            <MenuItem key={status} onSelect={() => move([lead], status)}>
              {LEAD_STATUS_LABELS[status]}
            </MenuItem>
          ),
        )}
        <MenuSeparator />
        <MenuItem onSelect={() => disqualify([lead], leadButtonId(lead.id))}>
          Disqualify…
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

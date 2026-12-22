import {
  LEAD_STATUS_LABELS,
  MAX_LEAD_BATCH,
  OPEN_LEAD_STATUSES,
  type LeadView,
  type OpenLeadStatus,
} from '@crm/contracts';
import { Button, Menu, MenuContent, MenuItem, MenuTrigger } from '@crm/ui';

export const BULK_ASSIGN_ID = 'directory-bulk-assign';
export const BULK_DISQUALIFY_ID = 'lead-bulk-disqualify';

/** Actions for the selected leads. A batch changes every lead or none. */
export function LeadBulkBar({
  selected,
  number,
  canAssign,
  assign,
  move,
  disqualify,
  clear,
}: {
  selected: LeadView[];
  number: (value: number) => string;
  canAssign: boolean;
  assign: () => void;
  move: (to: OpenLeadStatus) => void;
  disqualify: () => void;
  clear: () => void;
}) {
  const tooMany = selected.length > MAX_LEAD_BATCH;
  return (
    <section className="lead-bulk" aria-label="Selected leads">
      <p role="status">
        <strong>{number(selected.length)} selected</strong>
        {tooMany && (
          <span className="lead-bulk-limit">
            Select up to {MAX_LEAD_BATCH} leads.
          </span>
        )}
      </p>
      <div className="lead-bulk-actions">
        {canAssign && (
          <Button
            id={BULK_ASSIGN_ID}
            size="sm"
            variant="secondary"
            disabled={tooMany}
            onClick={assign}
          >
            Assign
          </Button>
        )}
        <Menu>
          <MenuTrigger asChild>
            <Button size="sm" variant="secondary" disabled={tooMany}>
              Change status
            </Button>
          </MenuTrigger>
          <MenuContent align="start">
            {OPEN_LEAD_STATUSES.map((status) => (
              <MenuItem key={status} onSelect={() => move(status)}>
                {LEAD_STATUS_LABELS[status]}
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
        <Button
          id={BULK_DISQUALIFY_ID}
          size="sm"
          variant="secondary"
          disabled={tooMany}
          onClick={disqualify}
        >
          Disqualify
        </Button>
        <Button size="sm" variant="ghost" onClick={clear}>
          Clear
        </Button>
      </div>
    </section>
  );
}

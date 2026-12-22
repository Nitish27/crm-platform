import { useId, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MAX_LEAD_REOPEN_DAYS, type LeadView } from '@crm/contracts';
import {
  Button,
  DateField,
  DialogClose,
  RadioGroup,
  RadioGroupItem,
  TextareaField,
} from '@crm/ui';
import { AuthApiError } from '../auth/api';
import { AuthFeedback } from '../auth/auth-feedback';
import { addDays, zonedDay } from '../activities/activity-time';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { useRegionalFormat } from '../settings/use-regional-format';
import { leadName } from './lead-format';
import { leadSettingsOptions } from './leads-api';
import { useLeadStatus } from './use-lead-status';
import './leads.css';

/** Asks why the leads are being disqualified and whether they should come back. */
export function DisqualifyDialog({
  context,
  leads,
  close,
  returnFocus,
}: {
  context: CollaborationContext;
  leads: LeadView[];
  close: () => void;
  returnFocus: string;
}) {
  const status = useLeadStatus(context);
  const settings = useQuery(leadSettingsOptions(context));
  const reasons = (settings.data?.reasons ?? []).filter(
    (reason) => !reason.archived,
  );
  // Dates are the member's calendar days.
  const today = zonedDay(
    new Date().toISOString(),
    useRegionalFormat().timeZone,
  );
  const [reasonId, setReasonId] = useState('');
  const [note, setNote] = useState('');
  const [reopenOn, setReopenOn] = useState('');
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const reasonError = useId();
  const [only] = leads;
  const one = leads.length === 1 && only ? only : null;
  const title = one
    ? `Disqualify ${leadName(one)}`
    : `Disqualify ${leads.length} leads`;
  const latest = addDays(today, MAX_LEAD_REOPEN_DAYS);
  const reopenProblem =
    reopenOn && (reopenOn < today || reopenOn > latest)
      ? 'Choose a date within the next two years.'
      : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status.pending) return;
    setChecked(true);
    if (!reasonId || reopenProblem) return;
    setError(null);
    try {
      await status.disqualify(leads, {
        reasonId,
        note: note.trim(),
        reopenOn: reopenOn || null,
      });
      close();
    } catch (failure) {
      // A conflict is explained by a notice and the list refreshes.
      if (
        failure instanceof AuthApiError &&
        failure.code === 'CRM_RECORD_CONFLICT'
      )
        close();
      else setError(failure as Error);
    }
  }

  return (
    <CrmDialog
      title={title}
      description={
        one
          ? 'The lead leaves your open lists. Its history and activities stay.'
          : 'These leads leave your open lists. Their history and activities stay.'
      }
      close={close}
      pending={status.pending}
      returnFocus={returnFocus}
    >
      <form className="auth-form disqualify-form" noValidate onSubmit={submit}>
        <fieldset
          className="disqualify-reasons"
          aria-describedby={checked && !reasonId ? reasonError : undefined}
        >
          <legend className="ui-label">Reason</legend>
          {settings.isPending ? (
            <p className="disqualify-hint">Loading reasons…</p>
          ) : reasons.length ? (
            <RadioGroup
              aria-label="Reason"
              value={reasonId}
              onValueChange={(value) => {
                setReasonId(value);
                const days = reasons.find(
                  (reason) => reason.id === value,
                )?.suggestReopenDays;
                if (days) setReopenOn(addDays(today, days));
              }}
            >
              {reasons.map((reason) => (
                <RadioGroupItem key={reason.id} value={reason.id}>
                  {reason.name}
                </RadioGroupItem>
              ))}
            </RadioGroup>
          ) : (
            <p className="disqualify-hint">
              No reasons are set up. Add one in Settings → Leads.
            </p>
          )}
          {checked && !reasonId && (
            <p id={reasonError} className="ui-field-error" role="alert">
              Choose a reason.
            </p>
          )}
        </fieldset>
        <TextareaField
          id="disqualify-note"
          label="Note"
          optional
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <div className="disqualify-reopen">
          <DateField
            id="disqualify-reopen"
            label="Reopen on"
            optional
            min={today}
            max={latest}
            value={reopenOn}
            error={checked ? reopenProblem : undefined}
            onChange={(event) => setReopenOn(event.target.value)}
          />
          <div className="lead-quick" role="group" aria-label="Quick dates">
            {(
              [
                ['In 30 days', 30],
                ['In 90 days', 90],
              ] as const
            ).map(([label, days]) => (
              <Button
                key={label}
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setReopenOn(addDays(today, days))}
              >
                {label}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setReopenOn('')}
            >
              Don't reopen
            </Button>
          </div>
          {reopenOn && (
            <p className="disqualify-hint">
              {one
                ? `On that day the lead returns to New, ${one.owner ? `stays with ${one.owner.name}` : 'stays unassigned'}, and gets a task to reconnect.`
                : 'On that day each lead returns to New, stays with its owner, and gets a task to reconnect.'}
            </p>
          )}
        </div>
        <AuthFeedback error={error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={status.pending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" variant="destructive" disabled={status.pending}>
            {status.pending ? 'Disqualifying…' : one ? 'Disqualify' : title}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

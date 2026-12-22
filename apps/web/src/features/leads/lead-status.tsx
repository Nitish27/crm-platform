import { LEAD_STATUS_LABELS, type LeadStatus } from '@crm/contracts';
import { Badge } from '@crm/ui';
import { Check } from 'lucide-react';
import { LEAD_STATUS_TONES } from './lead-stage';
import './leads.css';

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return (
    <Badge tone={LEAD_STATUS_TONES[status]}>{LEAD_STATUS_LABELS[status]}</Badge>
  );
}

/** The steps a lead moves through. Disqualified sits off the path. */
const PATH = [
  'NEW',
  'ATTEMPTING',
  'CONNECTED',
  'QUALIFIED',
  'CONVERTED',
] as const satisfies readonly LeadStatus[];

/**
 * Where the lead stands, as an ordered list with the current step marked.
 * A disqualified lead has no current step; its banner says why.
 */
export function LeadStatusPath({
  status,
  size,
}: {
  status: LeadStatus;
  size: 'compact' | 'full';
}) {
  const current = PATH.findIndex((step) => step === status);
  return (
    <ol className="lead-path" data-size={size} aria-label="Lead stage">
      {PATH.map((step, index) => {
        const state =
          current < 0 || index > current
            ? 'todo'
            : index === current
              ? 'current'
              : 'done';
        return (
          <li
            key={step}
            data-state={state}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            <span className="lead-path-mark" aria-hidden="true">
              {state === 'done' ? <Check size={12} /> : null}
            </span>
            <span
              className={
                size === 'compact' && state !== 'current'
                  ? 'sr-only'
                  : undefined
              }
            >
              {LEAD_STATUS_LABELS[step]}
              {state === 'done' ? (
                <span className="sr-only">, done</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

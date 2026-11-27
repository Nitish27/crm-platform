import { useState } from 'react';
import { AUDIT_ACTIONS, type AuditQuery } from '@crm/contracts';
import { Button, Input, Label } from '@crm/ui';

export type AuditFiltersValue = Omit<AuditQuery, 'limit' | 'cursor'>;
export function AuditFilters({
  workspace,
  apply,
}: {
  workspace: boolean;
  apply: (value: AuditFiltersValue) => void;
}) {
  const [error, setError] = useState('');
  return (
    <form
      className="audit-filters"
      onSubmit={(event) => {
        event.preventDefault();
        const input = new FormData(event.currentTarget);
        const from = String(input.get('from') ?? '');
        const to = String(input.get('to') ?? '');
        if (from && to && from > to) {
          setError('Choose an end date on or after the start date.');
          event.currentTarget
            .querySelector<HTMLInputElement>('#audit-to')
            ?.focus();
          return;
        }
        setError('');
        const action = String(
          input.get('action') ?? '',
        ) as AuditQuery['action'];
        apply({
          q: String(input.get('q') ?? '').trim(),
          ...(action ? { action } : {}),
          ...(from ? { from: `${from}T00:00:00Z` } : {}),
          ...(to ? { to: `${to}T23:59:59.999Z` } : {}),
        });
      }}
    >
      <div className="auth-field">
        <Label htmlFor="audit-search">Search activity</Label>
        <Input
          id="audit-search"
          name="q"
          maxLength={100}
          placeholder="Name, resource or action"
        />
      </div>
      <div className="auth-field">
        <Label htmlFor="audit-action">Action</Label>
        <select id="audit-action" name="action" className="workspace-select">
          <option value="">All actions</option>
          {Object.entries(AUDIT_ACTIONS)
            .filter(
              ([, item]) =>
                item.scope === (workspace ? 'workspace' : 'account'),
            )
            .map(([key, item]) => (
              <option key={key} value={key}>
                {item.label}
              </option>
            ))}
        </select>
      </div>
      <div className="auth-field">
        <Label htmlFor="audit-from">From date (UTC)</Label>
        <Input id="audit-from" name="from" type="date" />
      </div>
      <div className="auth-field">
        <Label htmlFor="audit-to">To date (UTC)</Label>
        <Input
          id="audit-to"
          name="to"
          type="date"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'audit-date-error' : undefined}
        />
      </div>
      <Button type="submit" variant="secondary">
        Apply filters
      </Button>
      {error && (
        <p className="auth-field-error" id="audit-date-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { mcpSupportInputSchema } from '@crm/contracts';
import { Button } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { mcpSupportAccessOptions, searchMcpSupport } from './mcp-api';

export function SupportTicketSearch({
  context,
}: {
  context: CollaborationContext;
}) {
  const access = useQuery(mcpSupportAccessOptions(context));
  return access.data?.available ? <SupportForm context={context} /> : null;
}

function SupportForm({ context }: { context: CollaborationContext }) {
  const [query, setQuery] = useState('');
  const lookup = useMutation({
    mutationFn: (value: string) => searchMcpSupport(context, value),
    gcTime: 0,
  });
  return (
    <section className="report-panel" aria-labelledby="assistant-support">
      <h2 id="assistant-support">Support tickets</h2>
      <form
        className="report-form"
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = mcpSupportInputSchema.safeParse({ query });
          if (parsed.success && !lookup.isPending)
            lookup.mutate(parsed.data.query);
        }}
      >
        <AuthField
          id="support-ticket-query"
          label="Search support tickets"
          value={query}
          maxLength={120}
          readOnly={lookup.isPending}
          required
          hint="This text is sent to the workspace’s approved support connector."
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            lookup.reset();
          }}
        />
        <div className="report-actions">
          <Button
            type="submit"
            disabled={
              !mcpSupportInputSchema.safeParse({ query }).success ||
              lookup.isPending
            }
          >
            Search support
          </Button>
        </div>
        {lookup.isPending && <p role="status">Searching support tickets…</p>}
        <AuthFeedback error={lookup.error} />
      </form>
      {lookup.data &&
        (lookup.data.tickets.length ? (
          <ul>
            {lookup.data.tickets.map((ticket) => (
              <li key={ticket.id}>
                <strong>{ticket.title}</strong> · {ticket.id} · {ticket.status}
              </li>
            ))}
          </ul>
        ) : (
          <p role="status">No matching support tickets.</p>
        ))}
    </section>
  );
}

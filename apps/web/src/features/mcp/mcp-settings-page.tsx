import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mcpGrantInputSchema, type McpGrantInput } from '@crm/contracts';
import { Button, StatusMessage } from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { SettingsLayout } from '../settings/settings-layout';
import {
  approveMcpGrant,
  mcpSettingsOptions,
  mcpSupportAccessOptions,
  revokeMcpGrant,
  setMcpSupport,
} from './mcp-api';
import '../reports/reports.css';
import './mcp.css';

export function McpSettingsPage() {
  return (
    <SettingsLayout>
      <CollaborationAccess permission="roles.manage">
        {(context) => <McpSettings context={context} />}
      </CollaborationAccess>
    </SettingsLayout>
  );
}

type Change =
  | { action: 'approve'; input: McpGrantInput }
  | { action: 'revoke'; id: string }
  | { action: 'support'; enabled: boolean };

function McpSettings({ context }: { context: CollaborationContext }) {
  const client = useQueryClient();
  const query = mcpSettingsOptions(context);
  const settings = useQuery(query);
  const change = useMutation({
    mutationFn: (request: Change) => {
      switch (request.action) {
        case 'approve':
          return approveMcpGrant(context, request.input);
        case 'revoke':
          return revokeMcpGrant(context, request.id);
        case 'support':
          return setMcpSupport(context, request.enabled);
      }
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: query.queryKey }),
        client.invalidateQueries({
          queryKey: mcpSupportAccessOptions(context).queryKey,
        }),
      ]);
    },
  });
  const data = settings.data;
  return (
    <div className="collaboration-page report-page">
      <PageHeader
        title="MCP integrations"
        description="Manage read-only tool connections for this workspace."
      />
      {settings.isPending && <PageSkeleton />}
      {settings.isError && (
        <StatusMessage
          title="MCP settings unavailable"
          tone="error"
          action={
            <Button onClick={() => void settings.refetch()}>Try again</Button>
          }
        >
          {settings.error.message}
        </StatusMessage>
      )}
      {data && (
        <>
          <section className="report-panel" aria-labelledby="mcp-connections">
            <h2 id="mcp-connections">External AI app connections</h2>
            {data.resource ? (
              <>
                <p>Use this server URL in your AI app.</p>
                <code className="mcp-identifier">{data.resource}</code>
                <GrantForm
                  pending={change.isPending}
                  approve={(input) =>
                    change.mutateAsync({ action: 'approve', input })
                  }
                />
              </>
            ) : (
              <p>The workspace’s OAuth provider setup is pending.</p>
            )}
            {data.grants.length > 0 && (
              <ul className="report-list">
                {data.grants.map((grant) => (
                  <li key={grant.id}>
                    <p>
                      <strong>{grant.label}</strong> · {grant.memberName}
                      {!grant.active && ' · Inactive provider'}
                    </p>
                    <dl className="mcp-grant-identifiers">
                      <dt>OAuth client ID</dt>
                      <dd className="mcp-identifier">{grant.clientId}</dd>
                      <dt>OAuth subject</dt>
                      <dd className="mcp-identifier">{grant.subject}</dd>
                    </dl>
                    <Button
                      variant="secondary"
                      disabled={change.isPending}
                      onClick={() =>
                        change.mutate({ action: 'revoke', id: grant.id })
                      }
                    >
                      Revoke {grant.label}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section
            className="report-panel"
            aria-labelledby="mcp-support-settings"
          >
            <h2 id="mcp-support-settings">Support ticket connector</h2>
            <p>
              {data.supportEnabled
                ? 'Members with Directory access can search support tickets from the CRM assistant.'
                : data.supportConfigured
                  ? 'Enable support ticket searches for this workspace.'
                  : 'Support connector setup is pending for this workspace.'}
            </p>
            {data.supportConfigured && !data.supportEnabled && (
              <Button
                disabled={change.isPending}
                onClick={() =>
                  change.mutate({ action: 'support', enabled: true })
                }
              >
                Enable support search
              </Button>
            )}
            {data.supportApproved && (
              <Button
                variant="secondary"
                disabled={change.isPending}
                onClick={() =>
                  change.mutate({ action: 'support', enabled: false })
                }
              >
                Revoke support approval
              </Button>
            )}
          </section>
          <AuthFeedback error={change.error} />
          {change.isSuccess && <p role="status">MCP settings updated</p>}
        </>
      )}
    </div>
  );
}

function GrantForm({
  pending,
  approve,
}: {
  pending: boolean;
  approve: (input: McpGrantInput) => Promise<unknown>;
}) {
  const [input, setInput] = useState({ label: '', clientId: '', subject: '' });
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      className="report-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const parsed = mcpGrantInputSchema.safeParse(input);
        setInvalid(!parsed.success);
        if (parsed.success)
          void approve(parsed.data)
            .then(() => setInput({ label: '', clientId: '', subject: '' }))
            .catch(() => {});
      }}
    >
      <p>
        Approve your OAuth identity using the client ID and subject from your
        identity provider. The app will use your current CRM permissions.
      </p>
      {(
        [
          ['label', 'Connection name', 80],
          ['clientId', 'OAuth client ID', 200],
          ['subject', 'OAuth subject', 200],
        ] as const
      ).map(([key, label, maxLength]) => (
        <AuthField
          key={key}
          id={`mcp-${key}`}
          label={label}
          value={input[key]}
          maxLength={maxLength}
          required
          readOnly={pending}
          onChange={(event) => {
            const value = event.currentTarget.value;
            setInput((current) => ({ ...current, [key]: value }));
            setInvalid(false);
          }}
        />
      ))}
      {invalid && (
        <p role="alert">Enter a valid name, client ID, and subject.</p>
      )}
      <div className="report-actions">
        <Button type="submit" disabled={pending}>
          Approve connection
        </Button>
      </div>
    </form>
  );
}

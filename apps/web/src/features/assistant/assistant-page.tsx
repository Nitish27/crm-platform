import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  DIRECTORY_LABELS,
  MAX_ASSISTANT_QUESTION_LENGTH,
  MAX_ASSISTANT_REPORT_ROWS,
  NATURAL_SEARCH_GROUP_LIMIT,
  REPORT_LABELS,
  crmAssistantInputSchema,
  type AssistantEvidence,
} from '@crm/contracts';
import { Button, StatusMessage } from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { DirectoryRecordLink } from '../directory/record-link';
import { SupportTicketSearch } from '../mcp/support-ticket-search';
import { ReportTable } from '../reports/report-result';
import { askAssistant, assistantAccessOptions } from './assistant-api';
import '../reports/reports.css';

export function AssistantPage() {
  return (
    <CollaborationAccess permission="directory.read">
      {(context) => <Assistant context={context} />}
    </CollaborationAccess>
  );
}

function Assistant({ context }: { context: CollaborationContext }) {
  const access = useQuery(assistantAccessOptions(context));
  return (
    <div className="collaboration-page report-page assistant-page">
      <PageHeader
        title="CRM assistant"
        description="Find workspace records and run reports from one question."
        actions={
          <Button variant="secondary" asChild>
            <Link to="/directory">Open all records</Link>
          </Button>
        }
      />
      {access.isPending ? (
        <PageSkeleton />
      ) : access.data?.available ? (
        <AssistantQuestion context={context} />
      ) : (
        <StatusMessage
          title="CRM assistant unavailable"
          action={
            access.isError ? (
              <Button onClick={() => void access.refetch()}>Try again</Button>
            ) : undefined
          }
        >
          {access.error?.message ??
            'Ask a workspace owner about enabling the assistant.'}
        </StatusMessage>
      )}
      <SupportTicketSearch context={context} />
    </div>
  );
}

function AssistantQuestion({ context }: { context: CollaborationContext }) {
  const [question, setQuestion] = useState('');
  const [validation, setValidation] = useState('');
  const result = useMutation({
    mutationFn: (query: string) => askAssistant(context, query),
    gcTime: 0,
  });
  return (
    <>
      <form
        className="report-panel report-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (result.isPending) return;
          const parsed = crmAssistantInputSchema.safeParse({ query: question });
          if (!parsed.success) {
            setValidation(
              `Enter a question of up to ${MAX_ASSISTANT_QUESTION_LENGTH} characters.`,
            );
            return;
          }
          setValidation('');
          result.mutate(parsed.data.query);
        }}
      >
        <AuthField
          id="assistant-question"
          label="What would you like to look up?"
          value={question}
          maxLength={MAX_ASSISTANT_QUESTION_LENGTH}
          readOnly={result.isPending}
          error={validation || undefined}
          hint="Try “Find contacts named Morgan and show lead sources for the last 30 days.” The AI provider receives your question."
          onChange={(event) => {
            setQuestion(event.currentTarget.value);
            setValidation('');
            result.reset();
          }}
        />
        <div className="report-actions">
          <Button type="submit" disabled={result.isPending}>
            Ask assistant
          </Button>
        </div>
        {result.isPending && <p role="status">Planning and running lookups…</p>}
        <AuthFeedback error={result.error} />
      </form>
      {result.data && (
        <section className="report-section" aria-labelledby="assistant-sources">
          <h2 id="assistant-sources">Sources</h2>
          <p role="status">
            Completed {result.data.evidence.length}{' '}
            {result.data.evidence.length === 1 ? 'lookup' : 'lookups'}.
          </p>
          <div className="report-list">
            {result.data.evidence.map((entry, index) => (
              <EvidenceCard key={index} entry={entry} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function EvidenceCard({ entry }: { entry: AssistantEvidence }) {
  if (entry.tool === 'run_report') {
    const { report } = entry;
    return (
      <article className="report-panel">
        <h3>
          {REPORT_LABELS[report.kind]} · Last {report.days} days
        </h3>
        <ReportTable
          result={report}
          truncationLimit={MAX_ASSISTANT_REPORT_ROWS}
        />
      </article>
    );
  }
  const { filter, records, hasMore } = entry;
  return (
    <article className="report-panel">
      <h3>{DIRECTORY_LABELS[filter.kind]} · Directory lookup</h3>
      {(filter.keywords || filter.owner) && (
        <p className="report-note">
          {filter.keywords && <>Matching “{filter.keywords}”</>}
          {filter.keywords && filter.owner && ' · '}
          {filter.owner === 'mine'
            ? 'Assigned to me'
            : filter.owner === 'unassigned'
              ? 'Unassigned'
              : ''}
        </p>
      )}
      {records.length ? (
        <ul>
          {records.map((record) => (
            <li key={record.id}>
              <DirectoryRecordLink record={record} />
              {record.summary && <> · {record.summary}</>}
            </li>
          ))}
        </ul>
      ) : (
        <p>No matching records.</p>
      )}
      {hasMore && (
        <p className="report-note">
          Showing the first {NATURAL_SEARCH_GROUP_LIMIT} matches. Narrow your
          question to see other records.
        </p>
      )}
    </article>
  );
}

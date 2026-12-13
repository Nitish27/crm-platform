import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  aiReportInputSchema,
  MAX_REPORT_QUESTION_LENGTH,
  type AiReportDraft,
} from '@crm/contracts';
import { Button } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { generateReport } from './reports-api';

export function AiReportForm({
  context,
  close,
  onGenerated,
}: {
  context: CollaborationContext;
  close: () => void;
  onGenerated: (draft: AiReportDraft) => void;
}) {
  const [query, setQuery] = useState('');
  const [validation, setValidation] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);
  const generate = useMutation({
    mutationFn: (phrase: string) => generateReport(context, phrase),
    gcTime: 0,
  });
  return (
    <section className="report-panel" aria-labelledby="ai-report-heading">
      <h2 id="ai-report-heading">Generate a report with AI</h2>
      <form
        className="report-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (generate.isPending) return;
          const parsed = aiReportInputSchema.safeParse({ query });
          if (!parsed.success) {
            setValidation(
              `Enter a report request of up to ${MAX_REPORT_QUESTION_LENGTH} characters.`,
            );
            return;
          }
          setValidation('');
          generate.mutate(parsed.data.query, { onSuccess: onGenerated });
        }}
      >
        <AuthField
          id="ai-report-query"
          ref={inputRef}
          label="What would you like to report on?"
          value={query}
          maxLength={MAX_REPORT_QUESTION_LENGTH}
          readOnly={generate.isPending}
          hint="Try “Show lead sources for the last 7 days.” The AI provider receives your request."
          error={validation || undefined}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setValidation('');
            generate.reset();
          }}
        />
        <div className="report-actions">
          <Button type="submit" disabled={generate.isPending}>
            Generate report
          </Button>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
        </div>
        {generate.isPending && <p role="status">Generating report…</p>}
        <AuthFeedback error={generate.error} />
      </form>
    </section>
  );
}

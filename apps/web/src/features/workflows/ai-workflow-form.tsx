import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  aiWorkflowRequestSchema,
  MAX_WORKFLOW_QUESTION_LENGTH,
  type WorkflowInput,
} from '@crm/contracts';
import { Button } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { generateWorkflow } from './workflows-api';

export function AiWorkflowForm({
  context,
  onDraft,
}: {
  context: CollaborationContext;
  onDraft: (draft: WorkflowInput) => void;
}) {
  const [query, setQuery] = useState('');
  const [validation, setValidation] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const generate = useMutation({
    mutationFn: (phrase: string) => generateWorkflow(context, phrase),
    gcTime: 0,
  });
  return (
    <form
      className="workflow-editor workflow-panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (generate.isPending) return;
        const parsed = aiWorkflowRequestSchema.safeParse({ query });
        if (!parsed.success) {
          setValidation(
            `Enter a workflow request of up to ${MAX_WORKFLOW_QUESTION_LENGTH} characters.`,
          );
          return;
        }
        setValidation('');
        generate.mutate(parsed.data.query, {
          onSuccess: ({ draft }) => onDraft(draft),
        });
      }}
    >
      <AuthField
        id="workflow-ai-query"
        ref={input}
        label="What should the workflow do?"
        value={query}
        maxLength={MAX_WORKFLOW_QUESTION_LENGTH}
        readOnly={generate.isPending}
        error={validation || undefined}
        hint="Try “When a lead becomes qualified, assign it to me and create a follow-up task due tomorrow.” The AI provider receives your request."
        onChange={(event) => {
          setQuery(event.currentTarget.value);
          setValidation('');
          generate.reset();
        }}
      />
      <div className="workflow-inline">
        <Button type="submit" disabled={generate.isPending}>
          Generate draft
        </Button>
        <Button variant="secondary" asChild>
          <Link to="/workflows/new" search={{}}>
            Create manually
          </Link>
        </Button>
      </div>
      {generate.isPending && <p role="status">Drafting workflow…</p>}
      <AuthFeedback error={generate.error} />
    </form>
  );
}

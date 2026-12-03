import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Label, StatusMessage, toast } from '@crm/ui';
import {
  CONVERSATION_SOURCE_LIMIT,
  conversationSummaryApprovalSchema,
  conversationSummaryInputSchema,
  type ActivityRecord,
  type ConversationSummary,
  type ConversationSummaryApproval,
  type ConversationSummaryInput,
} from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { generateConversationSummary, saveConversationSummary } from './api';

function noteBody(summary: ConversationSummary) {
  const bullets = (items: string[]) =>
    items.map((item) => '- ' + item).join('\n');
  return [
    summary.overview,
    ...(summary.keyPoints.length
      ? ['Key points\n' + bullets(summary.keyPoints)]
      : []),
    ...(summary.actionItems.length
      ? ['Action items\n' + bullets(summary.actionItems)]
      : []),
  ].join('\n\n');
}

export function ConversationSummaryDialog({
  context,
  record,
  revision,
  close,
}: {
  context: CollaborationContext;
  record: ActivityRecord;
  revision: number;
  close: () => void;
}) {
  const [conversation, setConversation] = useState('');
  const [draft, setDraft] = useState<ConversationSummaryApproval | null>(null);
  const [review, setReview] = useState(false);
  const [validation, setValidation] = useState('');
  const cache = useQueryClient();
  const generate = useMutation({
    mutationFn: (source: ConversationSummaryInput) =>
      generateConversationSummary(context, source),
    onError: (error) => refreshAfterConflict(cache, context, error),
    onSuccess: ({ draftId, summary }, source) => {
      setDraft({
        draftId,
        record: source.record,
        revision: source.revision,
        title: summary.title,
        body: noteBody(summary),
      });
      setReview(true);
    },
  });
  const save = useMutation({
    mutationFn: (approval: ConversationSummaryApproval) =>
      saveConversationSummary(context, approval),
    onError: (error) => refreshAfterConflict(cache, context, error),
    onSuccess: async () => {
      await refreshCrm(cache, context);
      close();
      toast.success('Conversation summary saved');
    },
  });
  const pending = generate.isPending || save.isPending;
  const reviewing = review && Boolean(draft);
  const stale = draft?.revision !== revision;
  useEffect(() => {
    if (reviewing)
      document.getElementById('conversation-summary-title')?.focus();
  }, [reviewing]);

  return (
    <CrmDialog
      title={
        reviewing ? 'Review conversation summary' : 'Summarize conversation'
      }
      description={
        reviewing
          ? 'Check the recap, key points, and action items before saving this note.'
          : 'Paste a text conversation. The conversation text is sent to the configured AI provider.'
      }
      returnFocus="activity-add-summary"
      close={close}
      pending={pending}
    >
      {reviewing && draft ? (
        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending || stale) return;
            const note = conversationSummaryApprovalSchema.safeParse(draft);
            if (!note.success) {
              setValidation('Enter a title and a plain-text note.');
              return;
            }
            setValidation('');
            save.mutate(note.data);
          }}
        >
          {stale && (
            <p role="status">
              The record changed. Generate a new draft before saving.
            </p>
          )}
          <AuthField
            id="conversation-summary-title"
            label="Note title"
            value={draft.title}
            maxLength={140}
            required
            disabled={pending}
            onChange={(event) =>
              setDraft({ ...draft, title: event.currentTarget.value })
            }
          />
          <div className="crm-filter-field">
            <Label htmlFor="conversation-summary-body">Summary note</Label>
            <textarea
              id="conversation-summary-body"
              className="ui-input activity-textarea"
              rows={9}
              maxLength={8000}
              required
              disabled={pending}
              value={draft.body}
              onChange={(event) =>
                setDraft({ ...draft, body: event.currentTarget.value })
              }
            />
          </div>
          <AuthFeedback error={save.error} />
          {validation && (
            <StatusMessage tone="error" title="Check the note">
              {validation}
            </StatusMessage>
          )}
          <div className="dialog-actions">
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => {
                setValidation('');
                setReview(false);
              }}
            >
              Back to conversation
            </Button>
            <Button type="submit" disabled={pending || stale}>
              {save.isPending ? 'Saving…' : 'Save summary note'}
            </Button>
          </div>
        </form>
      ) : (
        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            const source = conversationSummaryInputSchema.safeParse({
              record,
              revision,
              conversation,
            });
            if (!source.success) {
              setValidation(
                'Paste a plain-text conversation of 30 to 10,000 characters.',
              );
              return;
            }
            setValidation('');
            save.reset();
            generate.mutate(source.data);
          }}
        >
          <div className="crm-filter-field">
            <Label htmlFor="conversation-summary-source">
              Conversation text
            </Label>
            <textarea
              id="conversation-summary-source"
              className="ui-input activity-textarea"
              rows={9}
              minLength={30}
              maxLength={CONVERSATION_SOURCE_LIMIT}
              value={conversation}
              required
              disabled={pending}
              onChange={(event) => setConversation(event.currentTarget.value)}
            />
          </div>
          <AuthFeedback error={generate.error} />
          {validation && (
            <StatusMessage tone="error" title="Check the conversation">
              {validation}
            </StatusMessage>
          )}
          <div className="dialog-actions">
            <Button variant="secondary" disabled={pending} onClick={close}>
              Cancel
            </Button>
            {draft && (
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => {
                  setValidation('');
                  setReview(true);
                }}
              >
                Return to draft
              </Button>
            )}
            <Button type="submit" disabled={pending}>
              {generate.isPending
                ? 'Summarizing…'
                : draft
                  ? 'Generate new summary'
                  : 'Generate summary'}
            </Button>
          </div>
        </form>
      )}
    </CrmDialog>
  );
}

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AI_EMAIL_PURPOSE_LABELS,
  AI_EMAIL_TONE_LABELS,
  aiEmailDraftInputSchema,
  aiEmailPurposeSchema,
  aiEmailToneSchema,
  emailDraftTextSchema,
  type AiEmailDraftInput,
  type QueueDraftEmail,
} from '@crm/contracts';
import { Button, Label, StatusMessage, toast } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import {
  DealContactPicker,
  type ContactChoice,
} from '../crm/deal-contact-picker';
import {
  contactOptions,
  refreshAfterConflict,
  refreshCrm,
} from '../crm/queries';
import { generateEmailDraft, queueReviewedEmail } from './integrations-api';
import { AiEmailReview } from './ai-email-review';

export function AiEmailComposer({
  context,
  close,
}: {
  context: CollaborationContext;
  close: () => void;
}) {
  const [selected, setSelected] = useState<ContactChoice | null>(null);
  const [purpose, setPurpose] =
    useState<AiEmailDraftInput['purpose']>('FOLLOW_UP');
  const [tone, setTone] = useState<AiEmailDraftInput['tone']>('PROFESSIONAL');
  const [brief, setBrief] = useState('');
  const [draft, setDraft] = useState<QueueDraftEmail | null>(null);
  const [review, setReview] = useState(false);
  const [validation, setValidation] = useState('');
  const contact = useQuery({
    ...contactOptions(context, selected?.id ?? ''),
    enabled: Boolean(selected),
  });
  const record = contact.isSuccess ? contact.data.contact : null;
  const client = useQueryClient();
  const generate = useMutation({
    mutationFn: (input: AiEmailDraftInput) =>
      generateEmailDraft(context, input),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: ({ draft: text }, input) => {
      setDraft({
        ...text,
        contactId: input.contactId,
        contactRevision: input.contactRevision,
        requestKey: crypto.randomUUID(),
      });
      setReview(true);
    },
  });
  const send = useMutation({
    mutationFn: (input: QueueDraftEmail) => queueReviewedEmail(context, input),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async () => {
      await refreshCrm(client, context);
      close();
      toast.success('Email queued for delivery');
    },
  });
  const pending = generate.isPending || send.isPending;
  const currentRecipient = Boolean(
    draft &&
    record?.email &&
    record.id === draft.contactId &&
    record.revision === draft.contactRevision,
  );

  return (
    <CrmDialog
      title={review ? 'Review email draft' : 'Draft contact email with AI'}
      description={
        review
          ? 'Check the recipient and edit the draft before you send it.'
          : 'Your brief, purpose, and tone are sent to the configured AI provider.'
      }
      returnFocus="compose-ai-email"
      close={close}
      pending={pending}
    >
      {review && draft ? (
        <AiEmailReview
          draft={draft}
          email={record?.email ?? ''}
          currentRecipient={currentRecipient}
          pending={pending}
          error={send.error}
          validation={validation}
          change={(text) => setDraft({ ...draft, ...text })}
          back={() => {
            setReview(false);
            setValidation('');
          }}
          send={() => {
            if (!currentRecipient || pending) return;
            const text = emailDraftTextSchema.safeParse({
              subject: draft.subject,
              body: draft.body,
            });
            if (!text.success) {
              setValidation('Enter a subject and a plain-text message.');
              return;
            }
            setValidation('');
            send.mutate({ ...draft, ...text.data });
          }}
        />
      ) : (
        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!record?.email || pending) return;
            const input = aiEmailDraftInputSchema.safeParse({
              contactId: record.id,
              contactRevision: record.revision,
              purpose,
              tone,
              brief,
            });
            if (!input.success) {
              setValidation('Enter a brief of 8 to 1,200 characters.');
              return;
            }
            setValidation('');
            send.reset();
            generate.mutate(input.data);
          }}
        >
          <fieldset className="integration-fields" disabled={pending}>
            <DealContactPicker
              context={context}
              selected={selected}
              searchId="ai-email-recipient"
              recipient
              change={(next) => {
                setSelected(next);
                setDraft(null);
                generate.reset();
                send.reset();
              }}
            />
            {selected && contact.isPending && (
              <p role="status">Loading recipient…</p>
            )}
            {record && (
              <p className="report-note">
                {record.email || 'The contact has no email address.'}
              </p>
            )}
            <AuthFeedback error={contact.error} />
            <div className="report-field">
              <Label htmlFor="ai-email-purpose">Purpose</Label>
              <select
                id="ai-email-purpose"
                className="ui-input"
                value={purpose}
                onChange={(event) =>
                  setPurpose(
                    aiEmailPurposeSchema.parse(event.currentTarget.value),
                  )
                }
              >
                {aiEmailPurposeSchema.options.map((value) => (
                  <option key={value} value={value}>
                    {AI_EMAIL_PURPOSE_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div className="report-field">
              <Label htmlFor="ai-email-tone">Tone</Label>
              <select
                id="ai-email-tone"
                className="ui-input"
                value={tone}
                onChange={(event) =>
                  setTone(aiEmailToneSchema.parse(event.currentTarget.value))
                }
              >
                {aiEmailToneSchema.options.map((value) => (
                  <option key={value} value={value}>
                    {AI_EMAIL_TONE_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div className="report-field">
              <Label htmlFor="ai-email-brief">Drafting brief</Label>
              <textarea
                id="ai-email-brief"
                className="ui-input"
                required
                minLength={8}
                maxLength={1200}
                rows={4}
                value={brief}
                onChange={(event) => setBrief(event.currentTarget.value)}
              />
            </div>
          </fieldset>
          <AuthFeedback error={generate.error} />
          {validation && (
            <StatusMessage tone="error" title="Check the brief">
              {validation}
            </StatusMessage>
          )}
          <div className="report-actions">
            <Button variant="secondary" onClick={close} disabled={pending}>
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
            <Button type="submit" disabled={pending || !record?.email}>
              {generate.isPending
                ? 'Generating…'
                : draft
                  ? 'Generate new draft'
                  : 'Generate draft'}
            </Button>
          </div>
        </form>
      )}
    </CrmDialog>
  );
}

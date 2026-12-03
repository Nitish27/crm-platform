import { useEffect } from 'react';
import type { EmailDraftText } from '@crm/contracts';
import { Button, Label, StatusMessage } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';

export function AiEmailReview({
  draft,
  email,
  currentRecipient,
  pending,
  error,
  validation,
  change,
  back,
  send,
}: {
  draft: EmailDraftText;
  email: string;
  currentRecipient: boolean;
  pending: boolean;
  error: Error | null;
  validation: string;
  change: (text: EmailDraftText) => void;
  back: () => void;
  send: () => void;
}) {
  useEffect(() => {
    document.getElementById('ai-draft-subject')?.focus();
  }, []);
  return (
    <form
      className="auth-form"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <p className="report-note">Recipient {email || 'unavailable'}</p>
      {!currentRecipient && (
        <p role="status">
          The contact changed or is unavailable. Return to the brief to generate
          a draft for the current recipient.
        </p>
      )}
      <AuthField
        id="ai-draft-subject"
        label="Subject"
        required
        maxLength={200}
        disabled={pending}
        value={draft.subject}
        onChange={(event) =>
          change({ subject: event.currentTarget.value, body: draft.body })
        }
      />
      <div className="report-field">
        <Label htmlFor="ai-draft-body">Message body</Label>
        <textarea
          id="ai-draft-body"
          className="ui-input"
          required
          maxLength={8000}
          rows={8}
          disabled={pending}
          value={draft.body}
          onChange={(event) =>
            change({ subject: draft.subject, body: event.currentTarget.value })
          }
        />
      </div>
      <AuthFeedback error={error} />
      {validation && (
        <StatusMessage tone="error" title="Check the message">
          {validation}
        </StatusMessage>
      )}
      <div className="report-actions">
        <Button variant="secondary" onClick={back} disabled={pending}>
          Back to brief
        </Button>
        <Button type="submit" disabled={pending || !currentRecipient}>
          {pending ? 'Queuing…' : 'Send reviewed email'}
        </Button>
      </div>
    </form>
  );
}

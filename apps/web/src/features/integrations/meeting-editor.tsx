import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  meetingInputSchema,
  type MeetingInput,
  type MeetingView,
} from '@crm/contracts';
import { Button, Label, StatusMessage, toast } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import {
  DealContactPicker,
  type ContactChoice,
} from '../crm/deal-contact-picker';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { saveMeeting } from './integrations-api';

const toUtc = (local: string) => local + (local.length === 16 ? ':00Z' : 'Z');
export function MeetingEditor({
  context,
  original,
  close,
}: {
  context: CollaborationContext;
  original: MeetingView | null;
  close: () => void;
}) {
  const [title, setTitle] = useState(original?.title ?? '');
  const [description, setDescription] = useState(original?.description ?? '');
  const [contact, setContact] = useState<ContactChoice | null>(
    original?.contactId
      ? { id: original.contactId, name: 'Linked contact' }
      : null,
  );
  const [start, setStart] = useState(original?.startsAt.slice(0, -1) ?? '');
  const [end, setEnd] = useState(original?.endsAt.slice(0, -1) ?? '');
  const [validation, setValidation] = useState('');
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (input: MeetingInput) =>
      saveMeeting(context, input, original ?? undefined),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async () => {
      await refreshCrm(client, context);
      close();
      toast.success('Meeting saved');
    },
  });
  return (
    <CrmDialog
      title={original ? 'Edit meeting' : 'Schedule meeting'}
      description="Enter the meeting times in UTC. Download the calendar file after saving."
      close={close}
      pending={save.isPending}
      returnFocus={original ? 'meeting-' + original.id : 'new-calendar-meeting'}
    >
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          const input = meetingInputSchema.safeParse({
            title,
            description,
            startsAt: toUtc(start),
            endsAt: toUtc(end),
            contactId: contact?.id ?? null,
          });
          if (!input.success) {
            setValidation(
              input.error.issues[0]?.message ?? 'Review the meeting times.',
            );
            return;
          }
          setValidation('');
          save.mutate(input.data);
        }}
      >
        <fieldset className="integration-fields" disabled={save.isPending}>
          <AuthField
            id="meeting-title"
            label="Meeting title"
            required
            maxLength={140}
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
          />
          <AuthField
            id="meeting-start"
            label="Starts at (UTC)"
            type="datetime-local"
            step="any"
            required
            value={start}
            onChange={(event) => setStart(event.currentTarget.value)}
          />
          <AuthField
            id="meeting-end"
            label="Ends at (UTC)"
            type="datetime-local"
            step="any"
            required
            value={end}
            onChange={(event) => setEnd(event.currentTarget.value)}
          />
          <div className="report-field">
            <Label htmlFor="meeting-description">Description</Label>
            <textarea
              id="meeting-description"
              className="ui-input"
              maxLength={4000}
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.currentTarget.value)}
            />
          </div>
          {context.access.permissions.includes('contacts.read') && (
            <DealContactPicker
              context={context}
              selected={contact}
              change={setContact}
              searchId="meeting-contact-search"
            />
          )}
        </fieldset>
        {validation && (
          <StatusMessage tone="error" title="Check the meeting">
            {validation}
          </StatusMessage>
        )}
        <AuthFeedback error={save.error} />
        <div className="report-actions">
          <Button variant="secondary" onClick={close} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save meeting'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

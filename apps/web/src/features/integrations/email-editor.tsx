import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  emailTemplateInputSchema,
  renderEmailTemplate,
  type EmailTemplate,
  type EmailTemplateInput,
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
import {
  contactOptions,
  refreshAfterConflict,
  refreshCrm,
} from '../crm/queries';
import { queueEmail, saveTemplate } from './integrations-api';

export function TemplateEditor({
  context,
  original,
  close,
}: {
  context: CollaborationContext;
  original: EmailTemplate | null;
  close: () => void;
}) {
  const [form, setForm] = useState<EmailTemplateInput>(() =>
    original
      ? { name: original.name, subject: original.subject, body: original.body }
      : { name: '', subject: '', body: '' },
  );
  const [validation, setValidation] = useState('');
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (input: EmailTemplateInput) =>
      saveTemplate(context, input, original ?? undefined),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async () => {
      await refreshCrm(client, context);
      close();
      toast.success('Email template saved');
    },
  });
  return (
    <CrmDialog
      title={original ? 'Edit email template' : 'New email template'}
      description="Use {{firstName}}, {{lastName}}, and {{workspace}} to personalize a plain-text message."
      returnFocus={original ? 'template-' + original.id : 'new-email-template'}
      close={close}
      pending={save.isPending}
    >
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          const input = emailTemplateInputSchema.safeParse(form);
          if (!input.success) {
            setValidation(
              input.error.issues[0]?.message ?? 'Review the template.',
            );
            return;
          }
          setValidation('');
          save.mutate(input.data);
        }}
      >
        <AuthField
          id="template-name"
          label="Template name"
          required
          maxLength={120}
          value={form.name}
          onChange={(event) =>
            setForm({ ...form, name: event.currentTarget.value })
          }
        />
        <AuthField
          id="template-subject"
          label="Subject"
          required
          maxLength={200}
          value={form.subject}
          onChange={(event) =>
            setForm({ ...form, subject: event.currentTarget.value })
          }
        />
        <div className="report-field">
          <Label htmlFor="template-body">Message body</Label>
          <textarea
            id="template-body"
            className="ui-input"
            required
            maxLength={8000}
            rows={6}
            value={form.body}
            onChange={(event) =>
              setForm({ ...form, body: event.currentTarget.value })
            }
          />
        </div>
        {validation && (
          <StatusMessage tone="error" title="Check the template">
            {validation}
          </StatusMessage>
        )}
        <AuthFeedback error={save.error} />
        <div className="report-actions">
          <Button variant="secondary" onClick={close} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save template'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

export function EmailComposer({
  context,
  templates,
  close,
}: {
  context: CollaborationContext;
  templates: EmailTemplate[];
  close: () => void;
}) {
  const [selected, setSelected] = useState<ContactChoice | null>(null);
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? '');
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const contact = useQuery({
    ...contactOptions(context, selected?.id ?? ''),
    enabled: Boolean(selected),
  });
  const template = templates.find((item) => item.id === templateId);
  const record = contact.isSuccess ? contact.data.contact : null;
  const client = useQueryClient();
  const send = useMutation({
    mutationFn: (input: Parameters<typeof queueEmail>[1]) =>
      queueEmail(context, input),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async () => {
      await refreshCrm(client, context);
      close();
      toast.success('Email queued for delivery');
    },
  });
  const values = record
    ? {
        firstName: record.firstName,
        lastName: record.lastName,
        workspace: context.organizationName,
      }
    : null;
  return (
    <CrmDialog
      title="Send contact email"
      description="Review the recipient and message before sending."
      close={close}
      pending={send.isPending}
      returnFocus="compose-contact-email"
    >
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!record?.email || !template) return;
          send.mutate({
            requestKey,
            contactId: record.id,
            contactRevision: record.revision,
            templateId: template.id,
            templateRevision: template.revision,
          });
        }}
      >
        <fieldset className="integration-fields" disabled={send.isPending}>
          <DealContactPicker
            context={context}
            selected={selected}
            searchId="integration-recipient-search"
            recipient
            change={(next) => {
              setSelected(next);
              setRequestKey(crypto.randomUUID());
            }}
          />
          <div className="report-field">
            <Label htmlFor="email-template-choice">Email template</Label>
            <select
              id="email-template-choice"
              className="ui-input"
              value={templateId}
              onChange={(event) => {
                setTemplateId(event.currentTarget.value);
                setRequestKey(crypto.randomUUID());
              }}
            >
              {templates.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          {record && values && template && (
            <section
              className="report-panel email-preview"
              aria-label="Message preview"
            >
              <p className="report-note">
                {record.email || 'The contact has no email address.'}
              </p>
              <strong>{renderEmailTemplate(template.subject, values)}</strong>
              <p>{renderEmailTemplate(template.body, values)}</p>
            </section>
          )}
          {selected && contact.isPending && (
            <p role="status">Loading recipient…</p>
          )}
          <AuthFeedback error={contact.error} />
        </fieldset>
        <AuthFeedback error={send.error} />
        <div className="report-actions">
          <Button variant="secondary" disabled={send.isPending} onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={send.isPending || !record?.email || !template}
          >
            {send.isPending ? 'Queuing…' : 'Send email'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

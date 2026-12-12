import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  contactInputSchema,
  type ContactInput,
  type ContactView,
} from '@crm/contracts';
import type { z } from 'zod';
import { Button, DialogClose, toast } from '@crm/ui';
import { AuthField } from '../auth/auth-field';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { createContact, updateContact } from './api';
import { refreshAfterConflict, refreshCrm } from './queries';
import { CrmDialog } from './crm-dialog';
import { splitName, type NewRecordProps } from './new-record';
import { CompanyPicker, type CompanyChoice } from './company-picker';

export function ContactForm({
  context,
  contact,
  initialCompany,
  close,
  initialName,
  returnFocus,
  onAdded,
}: {
  context: CollaborationContext;
  contact?: ContactView;
  initialCompany?: CompanyChoice | undefined;
  close: () => void;
} & NewRecordProps) {
  const client = useQueryClient();
  const typed = splitName(initialName);
  const [revision] = useState(contact?.revision);
  const [company, setCompany] = useState<CompanyChoice | null>(
    contact?.company ?? initialCompany ?? null,
  );
  const canLink = context.access.permissions.includes('companies.read');
  const fields = [
    { key: 'firstName', label: 'First name', max: 100, type: 'text' },
    { key: 'lastName', label: 'Last name', max: 100, type: 'text' },
    { key: 'email', label: 'Email address', max: 254, type: 'email' },
    { key: 'phone', label: 'Phone number', max: 50, type: 'tel' },
    { key: 'title', label: 'Job title', max: 120, type: 'text' },
  ] as const;
  const form = useForm<
    z.input<typeof contactInputSchema>,
    unknown,
    ContactInput
  >({
    resolver: zodResolver(contactInputSchema),
    defaultValues: {
      firstName: contact?.firstName ?? typed.firstName,
      lastName: contact?.lastName ?? typed.lastName,
      email: contact?.email ?? '',
      phone: contact?.phone ?? '',
      title: contact?.title ?? '',
    },
  });
  const action = useMutation({
    mutationFn: ({ companyId: _companyId, ...input }: ContactInput) => {
      void _companyId;
      const companyId = canLink ? (company?.id ?? null) : null;
      return contact && revision !== undefined
        ? updateContact(context, contact.id, {
            ...input,
            revision,
            ...(canLink ? { companyId } : {}),
          })
        : createContact(context, { ...input, companyId });
    },
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  const submit = form.handleSubmit((input) =>
    action.mutate(input, {
      onSuccess: (result) => {
        close();
        if (contact) toast.success('Contact updated');
        else if (onAdded) onAdded(result.contact.id);
        else toast.success('Contact added');
      },
    }),
  );
  const title = contact ? 'Edit contact' : 'Add contact';
  return (
    <CrmDialog
      title={title}
      description="Save contact information for this workspace."
      close={close}
      pending={action.isPending}
      returnFocus={
        returnFocus ?? (contact ? 'crm-edit-contact' : 'crm-add-contact')
      }
    >
      <form className="auth-form" noValidate onSubmit={submit}>
        {fields.map(({ key, label, max, type }) => (
          <AuthField
            key={key}
            id={`crm-contact-${key}`}
            label={label}
            type={type}
            maxLength={max}
            {...form.register(key)}
            error={form.formState.errors[key]?.message}
          />
        ))}
        {canLink && (
          <CompanyPicker
            context={context}
            selected={company}
            onChange={setCompany}
          />
        )}
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={action.isPending}>
            {action.isPending ? 'Saving…' : contact ? 'Save contact' : title}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

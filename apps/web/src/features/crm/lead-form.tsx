import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  editableLeadStatusSchema,
  isOpenLeadStatus,
  LEAD_STATUS_LABELS,
  leadInputSchema,
  type LeadInput,
  type LeadView,
} from '@crm/contracts';
import type { z } from 'zod';
import { Button, DialogClose, SelectField, toast } from '@crm/ui';
import { AuthField } from '../auth/auth-field';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { createLead, updateLead } from './api';
import { refreshAfterConflict, refreshCrm } from './queries';
import { CrmDialog } from './crm-dialog';
import { splitName, type NewRecordProps } from './new-record';

const fields = [
  { key: 'firstName', label: 'First name', max: 100, type: 'text' },
  { key: 'lastName', label: 'Last name', max: 100, type: 'text' },
  { key: 'email', label: 'Email address', max: 254, type: 'email' },
  { key: 'phone', label: 'Phone number', max: 50, type: 'tel' },
  { key: 'title', label: 'Job title', max: 120, type: 'text' },
  { key: 'companyName', label: 'Company name', max: 120, type: 'text' },
  { key: 'source', label: 'Source', max: 100, type: 'text' },
] as const;

export function LeadForm({
  context,
  lead,
  close,
  initialName,
  returnFocus,
  onAdded,
}: {
  context: CollaborationContext;
  lead?: LeadView;
  close: () => void;
} & NewRecordProps) {
  const client = useQueryClient();
  const typed = splitName(initialName);
  const [revision] = useState(lead?.revision);
  const form = useForm<z.input<typeof leadInputSchema>, unknown, LeadInput>({
    resolver: zodResolver(leadInputSchema),
    defaultValues: {
      firstName: lead?.firstName ?? typed.firstName,
      lastName: lead?.lastName ?? typed.lastName,
      email: lead?.email ?? '',
      phone: lead?.phone ?? '',
      title: lead?.title ?? '',
      companyName: lead?.companyName ?? '',
      source: lead?.source ?? '',
      status: lead && isOpenLeadStatus(lead.status) ? lead.status : 'NEW',
    },
  });
  const action = useMutation({
    mutationFn: (input: LeadInput) =>
      lead && revision !== undefined
        ? updateLead(context, lead.id, { ...input, revision })
        : createLead(context, input),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });

  return (
    <CrmDialog
      title={lead ? 'Edit lead' : 'Add lead'}
      description="Save a potential customer and track their qualification status."
      close={close}
      pending={action.isPending}
      returnFocus={returnFocus ?? (lead ? 'crm-edit-lead' : 'crm-add-lead')}
    >
      <form
        className="auth-form"
        noValidate
        onSubmit={form.handleSubmit((input) =>
          action.mutate(input, {
            onSuccess: (result) => {
              close();
              if (lead) toast.success('Lead updated');
              else if (onAdded) onAdded(result.lead.id);
              else toast.success('Lead added');
            },
          }),
        )}
      >
        <SelectField
          label="Lead status"
          id="crm-edit-lead-status"
          {...form.register('status')}
        >
          {editableLeadStatusSchema.options.map((status) => (
            <option key={status} value={status}>
              {LEAD_STATUS_LABELS[status]}
            </option>
          ))}
        </SelectField>
        {fields.map(({ key, label, max, type }) => (
          <AuthField
            key={key}
            id={`crm-lead-${key}`}
            label={label}
            type={type}
            maxLength={max}
            {...form.register(key)}
            error={form.formState.errors[key]?.message}
          />
        ))}
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={action.isPending}>
            {action.isPending ? 'Saving…' : lead ? 'Save lead' : 'Add lead'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

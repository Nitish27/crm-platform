import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  companyInputSchema,
  type CompanyInput,
  type CompanyView,
} from '@crm/contracts';
import type { z } from 'zod';
import { Button, DialogClose, toast } from '@crm/ui';
import { AuthField } from '../auth/auth-field';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { createCompany, updateCompany } from './api';
import { refreshAfterConflict, refreshCrm } from './queries';
import { CrmDialog } from './crm-dialog';
import { type NewRecordProps } from './new-record';

export function CompanyForm({
  context,
  company,
  close,
  initialName,
  returnFocus,
  onAdded,
}: {
  context: CollaborationContext;
  company?: CompanyView;
  close: () => void;
} & NewRecordProps) {
  const client = useQueryClient();
  const [revision] = useState(company?.revision);
  const form = useForm<
    z.input<typeof companyInputSchema>,
    unknown,
    CompanyInput
  >({
    resolver: zodResolver(companyInputSchema),
    defaultValues: {
      name: company?.name ?? initialName ?? '',
      industry: company?.industry ?? '',
      website: company?.website ?? '',
    },
  });
  const action = useMutation({
    mutationFn: (input: CompanyInput) =>
      company && revision !== undefined
        ? updateCompany(context, company.id, { ...input, revision })
        : createCompany(context, input),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  const submit = form.handleSubmit((input) =>
    action.mutate(input, {
      onSuccess: (result) => {
        close();
        if (company) toast.success('Company updated');
        else if (onAdded) onAdded(result.company.id);
        else toast.success('Company added');
      },
    }),
  );
  const title = company ? 'Edit company' : 'Add company';
  return (
    <CrmDialog
      title={title}
      description="Save a company in this workspace."
      close={close}
      pending={action.isPending}
      returnFocus={
        returnFocus ?? (company ? 'crm-edit-company' : 'crm-add-company')
      }
    >
      <form className="auth-form" noValidate onSubmit={submit}>
        <AuthField
          id="crm-company-name"
          label="Company name"
          maxLength={120}
          {...form.register('name')}
          error={form.formState.errors.name?.message}
        />
        <AuthField
          id="crm-industry"
          label="Industry"
          maxLength={100}
          {...form.register('industry')}
          error={form.formState.errors.industry?.message}
        />
        <AuthField
          id="crm-website"
          label="Website"
          type="url"
          placeholder="https://example.com"
          maxLength={300}
          {...form.register('website')}
          error={form.formState.errors.website?.message}
        />
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={action.isPending}>
            {action.isPending ? 'Saving…' : company ? 'Save company' : title}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  DEAL_CURRENCIES,
  dealInputSchema,
  type DealInput,
  type DealView,
  type PipelineView,
} from '@crm/contracts';
import type { z } from 'zod';
import { Button, DialogClose, Label, toast } from '@crm/ui';
import { AuthField } from '../auth/auth-field';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from './crm-dialog';
import { CompanyPicker } from './company-picker';
import { DealContactPicker } from './deal-contact-picker';
import { createDeal, editDeal } from './deals-api';
import { refreshAfterConflict, refreshCrm } from './queries';

export function DealForm({
  context,
  pipeline,
  stageId,
  deal,
  close,
}: {
  context: CollaborationContext;
  pipeline: Pick<PipelineView, 'id' | 'name' | 'stages'>;
  stageId: string;
  deal?: DealView;
  close: () => void;
}) {
  const client = useQueryClient();
  const [revision] = useState(deal?.revision);
  const [company, setCompany] = useState(deal?.company ?? null);
  const [contact, setContact] = useState(deal?.contact ?? null);
  const companyAllowed = context.access.permissions.includes('companies.read');
  const contactAllowed = context.access.permissions.includes('contacts.read');
  const form = useForm<z.input<typeof dealInputSchema>, unknown, DealInput>({
    resolver: zodResolver(dealInputSchema),
    defaultValues: {
      name: deal?.name ?? '',
      amount: deal?.amount ?? null,
      currency: deal?.currency ?? 'USD',
      expectedCloseDate: deal?.expectedCloseDate ?? null,
      pipelineId: pipeline.id,
      stageId,
    },
  });
  const action = useMutation({
    mutationFn: (input: DealInput) => {
      if (!deal || revision === undefined)
        return createDeal(context, {
          ...input,
          companyId: company?.id ?? null,
          contactId: contact?.id ?? null,
        });
      return editDeal(context, deal.id, {
        revision,
        name: input.name,
        amount: input.amount,
        currency: input.currency,
        expectedCloseDate: input.expectedCloseDate,
        ...(companyAllowed ? { companyId: company?.id ?? null } : {}),
        ...(contactAllowed ? { contactId: contact?.id ?? null } : {}),
      });
    },
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });

  return (
    <CrmDialog
      title={deal ? 'Edit deal' : 'Add deal'}
      description={
        deal
          ? 'Update the deal value, closing date, and relationships.'
          : `Add an opportunity to ${pipeline.name}.`
      }
      pending={action.isPending}
      close={close}
      returnFocus={deal ? 'crm-edit-deal' : 'crm-add-deal'}
    >
      <form
        className="auth-form"
        noValidate
        onSubmit={form.handleSubmit((input) =>
          action.mutate(input, {
            onSuccess: () => {
              close();
              toast.success(deal ? 'Deal updated' : 'Deal added');
            },
          }),
        )}
      >
        <AuthField
          id="deal-name"
          label="Deal name"
          maxLength={140}
          {...form.register('name')}
          error={form.formState.errors.name?.message}
        />
        {!deal && (
          <div className="crm-filter-field">
            <Label htmlFor="deal-stage">Stage</Label>
            <select
              id="deal-stage"
              className="workspace-select"
              {...form.register('stageId')}
            >
              {pipeline.stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="deal-form-row">
          <AuthField
            id="deal-amount"
            label="Deal value"
            inputMode="decimal"
            maxLength={15}
            {...form.register('amount', {
              setValueAs: (value: string | null) => value?.trim() || null,
            })}
            error={form.formState.errors.amount?.message}
          />
          <div className="crm-filter-field">
            <Label htmlFor="deal-currency">Currency</Label>
            <select
              id="deal-currency"
              className="workspace-select"
              {...form.register('currency')}
            >
              {DEAL_CURRENCIES.map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </div>
        </div>
        <AuthField
          id="deal-close"
          label="Expected close date"
          type="date"
          {...form.register('expectedCloseDate', {
            setValueAs: (value: string) => value || null,
          })}
          error={form.formState.errors.expectedCloseDate?.message}
        />
        {(companyAllowed || contactAllowed) && (
          <details className="deal-relationships">
            <summary>Contact and company links</summary>
            {companyAllowed && (
              <CompanyPicker
                context={context}
                selected={company}
                onChange={setCompany}
              />
            )}
            {contactAllowed && (
              <DealContactPicker
                context={context}
                selected={contact}
                change={setContact}
              />
            )}
          </details>
        )}
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={action.isPending}>
            {action.isPending ? 'Saving…' : deal ? 'Save deal' : 'Add deal'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

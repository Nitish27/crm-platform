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
import { Button, DateField, DialogClose, SelectField, toast } from '@crm/ui';
import { AuthField } from '../auth/auth-field';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from './crm-dialog';
import { type NewRecordProps } from './new-record';
import { CompanyPicker } from './company-picker';
import { DealContactPicker } from './deal-contact-picker';
import { firstOpenStage } from './deal-format';
import { createDeal, editDeal } from './deals-api';
import { refreshAfterConflict, refreshCrm } from './queries';

export function DealForm({
  context,
  pipeline: initialPipeline,
  pipelines = [],
  stageId,
  deal,
  close,
  initialName,
  returnFocus,
  onAdded,
}: {
  context: CollaborationContext;
  pipeline: Pick<PipelineView, 'id' | 'name' | 'stages'>;
  /** Offers a pipeline choice for a new deal when there is more than one. */
  pipelines?: PipelineView[];
  stageId: string;
  deal?: DealView;
  close: () => void;
} & NewRecordProps) {
  const client = useQueryClient();
  const [pipeline, setPipeline] = useState(initialPipeline);
  const [revision] = useState(deal?.revision);
  const [company, setCompany] = useState(deal?.company ?? null);
  const [contact, setContact] = useState(deal?.contact ?? null);
  const companyAllowed = context.access.permissions.includes('companies.read');
  const contactAllowed = context.access.permissions.includes('contacts.read');
  const form = useForm<z.input<typeof dealInputSchema>, unknown, DealInput>({
    resolver: zodResolver(dealInputSchema),
    defaultValues: {
      name: deal?.name ?? initialName ?? '',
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
      returnFocus={returnFocus ?? (deal ? 'crm-edit-deal' : 'crm-add-deal')}
    >
      <form
        className="auth-form"
        noValidate
        onSubmit={form.handleSubmit((input) =>
          action.mutate(input, {
            onSuccess: (result) => {
              close();
              if (deal) toast.success('Deal updated');
              else if (onAdded) onAdded(result.deal.id);
              else toast.success('Deal added');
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
        {!deal && pipelines.length > 1 && (
          <SelectField
            label="Pipeline"
            id="deal-pipeline"
            value={pipeline.id}
            onChange={(event) => {
              const next = pipelines.find(
                ({ id }) => id === event.target.value,
              );
              if (!next) return;
              setPipeline(next);
              form.setValue('pipelineId', next.id);
              form.setValue('stageId', firstOpenStage(next));
            }}
          >
            {pipelines.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        )}
        {!deal && (
          <SelectField
            key={pipeline.id}
            label="Stage"
            id="deal-stage"
            {...form.register('stageId')}
          >
            {pipeline.stages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.name}
              </option>
            ))}
          </SelectField>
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
          <SelectField
            label="Currency"
            id="deal-currency"
            {...form.register('currency')}
          >
            {DEAL_CURRENCIES.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </SelectField>
        </div>
        <DateField
          id="deal-close"
          label="Expected close date"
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

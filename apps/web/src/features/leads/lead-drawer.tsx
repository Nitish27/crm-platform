import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import {
  LEAD_STATUS_LABELS,
  MIN_LEAD_MATCH_DIGITS,
  OPEN_LEAD_STATUSES,
  leadInputSchema,
  type LeadInput,
  type LeadView,
} from '@crm/contracts';
import {
  Button,
  Dialog,
  DialogClose,
  DialogDescription,
  DialogTitle,
  SelectField,
  SheetContent,
  TextField,
  toast,
} from '@crm/ui';
import { AuthApiError } from '../auth/api';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { createLead, updateLead } from '../crm/api';
import { splitName, type NewRecordProps } from '../crm/new-record';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import {
  leadMatchesOptions,
  leadSettingsOptions,
  type LeadMatchInput,
} from './leads-api';
import './leads.css';

type Values = z.input<typeof leadInputSchema>;
const fields = [
  { key: 'firstName', label: 'First name', max: 100, type: 'text' },
  { key: 'lastName', label: 'Last name', max: 100, type: 'text' },
  { key: 'email', label: 'Email', max: 254, type: 'email' },
  { key: 'phone', label: 'Phone', max: 50, type: 'tel' },
  { key: 'title', label: 'Job title', max: 120, type: 'text' },
  { key: 'companyName', label: 'Company', max: 120, type: 'text' },
] as const;
const blank = (source = ''): Values => ({
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  title: '',
  companyName: '',
  source,
  status: 'NEW',
});

/** Waits until a value has stopped changing for `delay` milliseconds. */
function useSettled<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/** Only the parts worth matching on: an email, a long enough phone, or the name with the company. */
function matchProbe(values: Partial<Values>, excludeLeadId?: string): string {
  const email = values.email?.trim() ?? '';
  const phone = values.phone?.trim() ?? '';
  const firstName = values.firstName?.trim() ?? '';
  const lastName = values.lastName?.trim() ?? '';
  const companyName = values.companyName?.trim() ?? '';
  const probe: LeadMatchInput = {
    ...(email.includes('@') ? { email } : {}),
    ...(phone.replace(/\D/g, '').length >= MIN_LEAD_MATCH_DIGITS
      ? { phone }
      : {}),
    ...(firstName && lastName && companyName
      ? { firstName, lastName, companyName }
      : {}),
  };
  if (!Object.keys(probe).length) return '';
  return JSON.stringify({
    ...probe,
    ...(excludeLeadId ? { excludeLeadId } : {}),
  });
}

/**
 * Adds or edits a lead beside the page. Only the fields scroll; the title and
 * buttons stay in view. A click beside the drawer keeps what was typed.
 */
export function LeadDrawer({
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
  // Edits are saved against the version that was opened.
  const [revision] = useState(lead?.revision);
  const form = useForm<Values, unknown, LeadInput>({
    resolver: zodResolver(leadInputSchema),
    defaultValues: lead
      ? {
          firstName: lead.firstName,
          lastName: lead.lastName,
          email: lead.email,
          phone: lead.phone,
          title: lead.title,
          companyName: lead.companyName,
          source: lead.source,
          status: 'NEW',
        }
      : { ...blank(), ...typed },
  });
  const settings = useQuery(leadSettingsOptions(context));
  const sources = [
    ...(settings.data?.sources ?? [])
      .filter((source) => !source.archived)
      .map((source) => source.name),
  ];
  if (lead?.source && !sources.includes(lead.source)) sources.push(lead.source);

  const values = useWatch({ control: form.control });
  const probe = useSettled(matchProbe(values, lead?.id), 400);
  const matches = useQuery(
    leadMatchesOptions(
      context,
      probe ? (JSON.parse(probe) as LeadMatchInput) : {},
      Boolean(probe),
    ),
  );
  const possible = probe ? matches.data : undefined;
  const duplicates = possible
    ? possible.leads.length + possible.contacts.length
    : 0;

  const action = useMutation({
    mutationFn: ({ status, ...input }: LeadInput) =>
      lead && revision !== undefined
        ? updateLead(context, lead.id, { ...input, revision })
        : createLead(context, { ...input, status }),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => {
      void refreshAfterConflict(client, context, error);
      if (!(error instanceof AuthApiError)) return;
      for (const { key } of fields)
        if (error.fields?.[key]) {
          form.setError(
            key,
            { message: error.fields[key] },
            { shouldFocus: true },
          );
          break;
        }
    },
  });
  const submit = (another: boolean) =>
    form.handleSubmit((input) =>
      action.mutate(input, {
        onSuccess: (result) => {
          if (another) {
            toast.success('Lead added');
            form.reset(blank(input.source));
            form.setFocus('firstName');
            return;
          }
          close();
          if (lead) toast.success('Lead updated');
          else if (onAdded) onAdded(result.lead.id);
          else toast.success('Lead added');
        },
      }),
    );

  return (
    <Dialog open onOpenChange={(open) => !open && !action.isPending && close()}>
      <SheetContent
        side="right"
        closeLabel="Close"
        className="lead-drawer"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          form.setFocus('firstName');
        }}
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (
            document.getElementById(
              returnFocus ?? (lead ? 'crm-edit-lead' : 'crm-add-lead'),
            ) ?? document.querySelector<HTMLElement>('#main h1')
          )?.focus();
        }}
      >
        <header className="ui-sheet-header">
          <DialogTitle>{lead ? 'Edit lead' : 'Add lead'}</DialogTitle>
          <DialogDescription>
            {lead
              ? 'Change how to reach this lead and where they came from.'
              : 'Someone who might buy. Qualify them, then convert them to a contact and deal.'}
          </DialogDescription>
        </header>
        <form
          className="ui-sheet-form"
          noValidate
          onSubmit={(event) => void submit(false)(event)}
        >
          <div className="ui-sheet-body lead-drawer-fields">
            {fields.map(({ key, label, max, type }) => (
              <TextField
                key={key}
                id={`lead-${key}`}
                label={label}
                type={type}
                maxLength={max}
                optional={key !== 'firstName'}
                {...form.register(key)}
                error={form.formState.errors[key]?.message}
              />
            ))}
            {possible && duplicates > 0 && (
              <div className="lead-duplicates" role="status">
                <strong>Possible duplicate:</strong>
                <ul>
                  {possible.leads.map((match) => (
                    <li key={match.id}>
                      <Link
                        to="/leads/$leadId"
                        params={{ leadId: match.id }}
                        onClick={close}
                      >
                        {`${match.name} · ${LEAD_STATUS_LABELS[match.status]} · ${match.owner?.name ?? 'Unassigned'}`}
                      </Link>
                    </li>
                  ))}
                  {possible.contacts.map((match) => (
                    <li key={match.id}>
                      <Link
                        to="/contacts/$contactId"
                        params={{ contactId: match.id }}
                        onClick={close}
                      >
                        {`${match.name} · contact`}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <SelectField
              id="lead-source"
              label="Source"
              optional
              placeholder="No source"
              options={sources.map((name) => ({ value: name, label: name }))}
              {...form.register('source')}
              error={form.formState.errors.source?.message}
            />
            {!lead && (
              <SelectField
                id="lead-status"
                label="Status"
                options={OPEN_LEAD_STATUSES.map((status) => ({
                  value: status,
                  label: LEAD_STATUS_LABELS[status],
                }))}
                {...form.register('status')}
              />
            )}
          </div>
          <footer className="ui-sheet-footer">
            <AuthFeedback error={action.error} />
            <div className="lead-drawer-actions">
              <DialogClose asChild>
                <Button variant="ghost" disabled={action.isPending}>
                  Cancel
                </Button>
              </DialogClose>
              {!lead && (
                <Button
                  variant="secondary"
                  disabled={action.isPending}
                  onClick={(event) => void submit(true)(event)}
                >
                  Save and add another
                </Button>
              )}
              <Button type="submit" disabled={action.isPending}>
                {action.isPending ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </footer>
        </form>
      </SheetContent>
    </Dialog>
  );
}

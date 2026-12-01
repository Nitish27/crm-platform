import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose, Label, toast } from '@crm/ui';
import type { LeadConvert, LeadView } from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { convertLead } from './api';
import { CompanyPicker, type CompanyChoice } from './company-picker';
import { CrmDialog } from './crm-dialog';
import { refreshAfterConflict, refreshCrm } from './queries';

type Mode = LeadConvert['company']['mode'];

export function LeadConversion({
  context,
  lead,
  close,
}: {
  context: CollaborationContext;
  lead: LeadView;
  close: () => void;
}) {
  const [revision] = useState(lead.revision);
  const [companyName] = useState(lead.companyName);
  const [mode, setMode] = useState<Mode>('none');
  const [selected, setSelected] = useState<CompanyChoice | null>(null);
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: (company: LeadConvert['company']) =>
      convertLead(context, lead.id, { revision, company }),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  const company =
    mode === 'existing'
      ? selected && { mode, companyId: selected.id }
      : { mode };

  return (
    <CrmDialog
      title="Convert lead"
      description="Create a contact from this lead. You can link the contact to a company."
      close={close}
      pending={action.isPending}
      returnFocus="crm-convert-lead"
    >
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!company) return;
          action.mutate(company, {
            onSuccess: () => {
              close();
              toast.success('Lead converted');
            },
          });
        }}
      >
        <div className="crm-filter-field">
          <Label htmlFor="crm-conversion-company">
            Company for new contact
          </Label>
          <select
            id="crm-conversion-company"
            className="workspace-select"
            value={mode}
            disabled={action.isPending}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'none' || value === 'new' || value === 'existing')
                setMode(value);
            }}
          >
            <option value="none">No company</option>
            {context.access.permissions.includes('companies.read') && (
              <option value="existing">Link to an existing company</option>
            )}
            {companyName &&
              context.access.permissions.includes('companies.create') && (
                <option value="new">Create company from lead</option>
              )}
          </select>
        </div>
        {mode === 'new' && <p>New company: {companyName}</p>}
        {mode === 'existing' && (
          <CompanyPicker
            context={context}
            selected={selected}
            onChange={setSelected}
          />
        )}
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={action.isPending || !company}>
            {action.isPending ? 'Converting…' : 'Convert lead'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

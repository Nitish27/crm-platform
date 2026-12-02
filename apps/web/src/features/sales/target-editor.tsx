import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DialogClose, Button, toast } from '@crm/ui';
import {
  salesTargetInputSchema,
  type SalesReportQuery,
  type SalesTarget,
} from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { saveSalesTarget } from './sales-api';

export function TargetEditor({
  context,
  period,
  target,
  close,
}: {
  context: CollaborationContext;
  period: SalesReportQuery;
  target: SalesTarget | null;
  close: () => void;
}) {
  const client = useQueryClient();
  const [amount, setAmount] = useState(target?.amount ?? '');
  const [invalid, setInvalid] = useState('');
  const mutation = useMutation({
    mutationFn: (input: Parameters<typeof saveSalesTarget>[1]) =>
      saveSalesTarget(context, input),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async () => {
      await refreshCrm(client, context);
      close();
      toast.success('Sales target saved');
    },
  });
  return (
    <CrmDialog
      title={target ? 'Edit sales target' : 'Set sales target'}
      description={`Set the workspace’s won-value goal in ${period.currency} for ${period.month}.`}
      pending={mutation.isPending}
      close={close}
      returnFocus="sales-edit-target"
    >
      <form
        className="auth-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const input = salesTargetInputSchema.safeParse({
            ...period,
            amount: amount.trim(),
            revision: target?.revision ?? null,
          });
          if (!input.success) {
            setInvalid(
              input.error.issues[0]?.message ?? 'Enter a valid sales target.',
            );
            return;
          }
          setInvalid('');
          mutation.mutate(input.data);
        }}
      >
        <AuthField
          id="sales-target-amount"
          label="Target amount"
          inputMode="decimal"
          value={amount}
          maxLength={15}
          error={invalid || undefined}
          onChange={(event) => setAmount(event.currentTarget.value)}
          disabled={mutation.isPending}
        />
        <AuthFeedback error={mutation.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={mutation.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Save target'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

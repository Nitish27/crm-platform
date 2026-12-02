import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Label, toast } from '@crm/ui';
import {
  PLATFORM_REASON_LABELS,
  platformReasonSchema,
  type PlatformIntent,
  type PlatformReason,
  type PlatformWorkspace,
} from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import { CrmDialog } from '../crm/crm-dialog';
import { platformKey, runPlatformAction, type Operator } from './platform-api';

const actions: Record<PlatformIntent, { label: string; effect: string }> = {
  SUSPEND: {
    label: 'Suspend workspace',
    effect:
      'Block workspace access and hold workflow, report, email and webhook jobs.',
  },
  RESTORE: {
    label: 'Restore workspace',
    effect:
      'Members can select the workspace again. Jobs resume subject to report and webhook controls.',
  },
  PAUSE_REPORTS: {
    label: 'Pause scheduled reports',
    effect: 'Hold automatic report refreshes and preserve their schedules.',
  },
  RESUME_REPORTS: {
    label: 'Resume scheduled reports',
    effect: 'Allow automatic report refreshes while the workspace is active.',
  },
  PAUSE_WEBHOOKS: {
    label: 'Pause webhook delivery',
    effect: 'Hold queued webhook deliveries and preserve retry counts.',
  },
  RESUME_WEBHOOKS: {
    label: 'Resume webhook delivery',
    effect: 'Allow queued webhook deliveries while the workspace is active.',
  },
  EXTEND_TRIAL: {
    label: 'Extend trial by 7 days',
    effect:
      'Add seven days to the current CRM trial. Each workspace can use this extension once.',
  },
  REFRESH_SUBSCRIPTION: {
    label: 'Refresh subscription',
    effect:
      'Read the subscription from Stripe and update the workspace billing status.',
  },
};

export function PlatformActions({
  operator,
  workspace,
}: {
  operator: Operator;
  workspace: PlatformWorkspace;
}) {
  const [selected, setSelected] = useState<{
    intent: PlatformIntent;
    revision: number;
  } | null>(null);
  const available: PlatformIntent[] = [
    workspace.suspendedAt ? 'RESTORE' : 'SUSPEND',
    workspace.reportsPaused ? 'RESUME_REPORTS' : 'PAUSE_REPORTS',
    workspace.webhooksPaused ? 'RESUME_WEBHOOKS' : 'PAUSE_WEBHOOKS',
    ...(workspace.source === 'TRIAL' && !workspace.trialExtendedAt
      ? ['EXTEND_TRIAL' as const]
      : []),
    ...(workspace.canRefreshSubscription
      ? ['REFRESH_SUBSCRIPTION' as const]
      : []),
  ];
  return (
    <section className="platform-panel" aria-labelledby="platform-actions">
      <h2 id="platform-actions">Administrator controls</h2>
      <div className="platform-action-buttons">
        {available.map((intent) => (
          <Button
            key={intent}
            id={intent}
            variant={intent === 'SUSPEND' ? 'destructive' : 'secondary'}
            onClick={() =>
              setSelected({ intent, revision: workspace.revision })
            }
          >
            {actions[intent].label}
          </Button>
        ))}
      </div>
      {selected && (
        <ConfirmAction
          operator={operator}
          workspace={workspace}
          {...selected}
          close={() => setSelected(null)}
        />
      )}
    </section>
  );
}

function ConfirmAction({
  operator,
  workspace,
  intent,
  revision,
  close,
}: {
  operator: Operator;
  workspace: PlatformWorkspace;
  intent: PlatformIntent;
  revision: number;
  close: () => void;
}) {
  const [reason, setReason] = useState<PlatformReason | ''>('');
  const cache = useQueryClient();
  const { label, effect } = actions[intent];
  const mutation = useMutation({
    mutationFn: (confirmedReason: PlatformReason) =>
      runPlatformAction(workspace.id, {
        intent,
        revision,
        reason: confirmedReason,
      }),
    onSuccess: () => {
      toast.success('Workspace updated');
      close();
    },
    onSettled: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: platformKey(operator.userId) }),
        cache.invalidateQueries({
          queryKey: ['organizations', operator.userId],
        }),
        cache.invalidateQueries({
          queryKey: ['tenant', operator.userId, workspace.id],
        }),
      ]);
    },
  });
  const stale = revision !== workspace.revision;
  return (
    <CrmDialog
      title={label}
      description={workspace.name + '. ' + effect}
      close={close}
      pending={mutation.isPending}
      returnFocus={intent}
    >
      <form
        className="platform-confirm"
        onSubmit={(event) => {
          event.preventDefault();
          if (reason && !stale && !mutation.isPending) mutation.mutate(reason);
        }}
      >
        <div className="platform-field">
          <Label htmlFor="platform-reason">Reason</Label>
          <select
            className="ui-input"
            id="platform-reason"
            value={reason}
            required
            disabled={mutation.isPending}
            onChange={(event) => {
              const result = platformReasonSchema.safeParse(event.target.value);
              setReason(result.success ? result.data : '');
            }}
          >
            <option value="">Choose a reason</option>
            {platformReasonSchema.options.map((value) => (
              <option key={value} value={value}>
                {PLATFORM_REASON_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        {stale && (
          <p role="status">
            The workspace changed. Close this dialog and review the updated
            details.
          </p>
        )}
        <AuthFeedback error={mutation.error} />
        <div className="platform-action-buttons">
          <Button
            type="button"
            variant="secondary"
            disabled={mutation.isPending}
            onClick={close}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant={intent === 'SUSPEND' ? 'destructive' : 'default'}
            disabled={!reason || stale || mutation.isPending}
          >
            {mutation.isPending ? 'Saving…' : label}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

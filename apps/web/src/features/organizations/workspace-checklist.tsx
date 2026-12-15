import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check, Circle, Minus } from 'lucide-react';
import {
  optionalOnboardingStepSchema,
  type ChecklistItem,
} from '@crm/contracts';
import { Button } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import type { Scope } from '../collaboration/api';
import { setOnboardingSkipped } from '../settings/api';
import { setupDestinations } from './setup-destinations';

export function WorkspaceChecklist({
  scope,
  items,
}: {
  scope: Scope;
  items: ChecklistItem[];
}) {
  return (
    <ul className="workspace-checklist setup-checklist">
      {items.map((item) => (
        <ChecklistStep key={item.key} scope={scope} item={item} />
      ))}
    </ul>
  );
}
function ChecklistStep({ scope, item }: { scope: Scope; item: ChecklistItem }) {
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: () =>
      setOnboardingSkipped(
        scope,
        optionalOnboardingStepSchema.parse(item.key),
        item.status !== 'skipped',
      ),
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: ['tenant', scope.userId, scope.organizationId, 'home'],
      });
      void client.invalidateQueries({ queryKey: ['account', scope.userId] });
    },
  });
  const Icon =
    item.status === 'complete'
      ? Check
      : item.status === 'skipped'
        ? Minus
        : Circle;
  return (
    <li>
      <Icon size={17} aria-hidden="true" />
      <div className="setup-step">
        <strong>{item.title}</strong>
        <span>{item.description}</span>
        <span className="setup-status">
          {item.status === 'complete'
            ? 'Complete'
            : item.status === 'skipped'
              ? 'Skipped'
              : 'Optional'}
        </span>
        {item.status !== 'complete' && (
          <div className="setup-actions">
            {item.action && (
              <Link to={setupDestinations[item.action]}>Open settings</Link>
            )}
            {item.optional && (
              <Button
                variant="ghost"
                size="sm"
                disabled={action.isPending}
                onClick={() => action.mutate()}
              >
                {item.status === 'skipped' ? 'Restore step' : 'Skip step'}
              </Button>
            )}
          </div>
        )}
        <AuthFeedback error={action.error} />
      </div>
    </li>
  );
}

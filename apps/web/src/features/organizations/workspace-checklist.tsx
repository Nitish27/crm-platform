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

const destinations = {
  preferences: '/settings/preferences',
  members: '/members',
  teams: '/teams',
  'workspace-settings': '/settings/workspace',
} as const;
export function WorkspaceChecklist({
  scope,
  items,
}: {
  scope: Scope;
  items: ChecklistItem[];
}) {
  const done = items.filter((item) => item.status === 'complete').length;
  return (
    <section
      className="workspace-card"
      aria-labelledby="workspace-setup-heading"
    >
      <p className="section-eyebrow">AT YOUR OWN PACE</p>
      <h2 id="workspace-setup-heading">Your setup</h2>
      <p>
        {done} of {items.length} steps complete. Optional steps can wait.
      </p>
      <ul className="workspace-checklist setup-checklist">
        {items.map((item) => (
          <ChecklistStep key={item.key} scope={scope} item={item} />
        ))}
      </ul>
    </section>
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
              <Link to={destinations[item.action]}>Open settings</Link>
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

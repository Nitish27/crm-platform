import type { OrganizationDetails } from '@crm/contracts';
import { Button } from '@crm/ui';
import { ArrowLeft, ArrowRight, Building2 } from 'lucide-react';

export function OnboardingReview({
  details,
  pending,
  onBack,
  onCreate,
}: {
  details: OrganizationDetails;
  pending: boolean;
  onBack: () => void;
  onCreate: () => void;
}) {
  return (
    <div className="workspace-review">
      <div className="workspace-review-title">
        <span className="workspace-icon">
          <Building2 size={23} aria-hidden="true" />
        </span>
        <div>
          <strong>{details.name}</strong>
          <span>Your new shared workspace</span>
        </div>
      </div>
      <dl className="workspace-review-details">
        <div>
          <dt>Identifier</dt>
          <dd>{details.slug}</dd>
        </div>
        <div>
          <dt>Time zone</dt>
          <dd>{details.timeZone.replaceAll('_', ' ')}</dd>
        </div>
        <div>
          <dt>Your role</dt>
          <dd>Owner</dd>
        </div>
      </dl>
      <p className="workspace-review-note">
        Your verified account will own this workspace. Your existing workspaces
        stay available from the workspace menu.
      </p>
      <div className="wizard-actions">
        <Button variant="secondary" onClick={onBack} disabled={pending}>
          <ArrowLeft size={16} aria-hidden="true" />
          Back to details
        </Button>
        <Button onClick={onCreate} disabled={pending}>
          {pending ? 'Creating workspace…' : 'Create workspace'}
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

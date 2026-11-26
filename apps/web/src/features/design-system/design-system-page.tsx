import { Button, StatusMessage } from '@crm/ui';
import { Link } from '@tanstack/react-router';
import { PageHeader } from '../../app/components/page-header';
import { AuthLayout } from '../../app/layouts/auth-layout';
import { GuideSection } from './guide-section';
import { TokenReference } from './token-reference';
import { InteractionExamples } from './interaction-examples';
import { FeedbackExamples } from './feedback-examples';

export function DesignSystemPage() {
  return (
    <div className="design-system-page">
      <PageHeader
        eyebrow="THE DETAILS MATTER"
        title="Interface kit"
        description="The building blocks of a workspace that feels like one product."
        actions={
          <Button variant="secondary" asChild>
            <Link to="/settings/appearance">Change appearance</Link>
          </Button>
        }
      />
      <InteractionExamples />
      <TokenReference />
      <FeedbackExamples />
      <GuideSection
        id="typography"
        title="Typography & rhythm"
        description="Self-hosted Geist, a four-pixel spacing rhythm, and a restrained set of surfaces."
      >
        <div className="type-specimen">
          <span className="type-specimen-glyph" aria-hidden="true">
            Aa
          </span>
          <div>
            <h3>Geist Variable</h3>
            <p>Clear at a glance. Comfortable over a working day.</p>
            <div className="type-specimen-meta">
              <span>100–900 variable weight</span>
              <span>Locally served font files</span>
              <span>4px spacing unit</span>
            </div>
          </div>
        </div>
      </GuideSection>
      <GuideSection
        id="auth-layout"
        title="A focused entrance"
        description="A reusable authentication layout. This is a visual preview for the next milestone."
      >
        <div
          aria-label="Authentication layout preview"
          className="auth-preview"
        >
          <AuthLayout
            preview
            title="Your next workspace"
            description="A focused frame for future account flows."
          >
            <StatusMessage title="Authentication follows in milestone 1.3">
              The layout is ready for secure sign-in and registration. Account
              actions are not available in this milestone.
            </StatusMessage>
          </AuthLayout>
        </div>
      </GuideSection>
    </div>
  );
}

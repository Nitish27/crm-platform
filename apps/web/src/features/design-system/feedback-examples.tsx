import { useState } from 'react';
import { Button, StatusMessage } from '@crm/ui';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { GuideSection } from './guide-section';

export function FeedbackExamples() {
  const [error, setError] = useState(true);
  return (
    <GuideSection
      id="feedback"
      title="Every state gets a little care"
      description="Clear loading, empty, error, and success patterns make a workspace easier to trust."
    >
      <div className="feedback-grid">
        <div>
          <h3>Recoverable feedback</h3>
          {error ? (
            <StatusMessage
              tone="error"
              title="Example request failed"
              action={
                <Button variant="secondary" onClick={() => setError(false)}>
                  Retry example
                </Button>
              }
            >
              An example of an error that offers a clear next step.
            </StatusMessage>
          ) : (
            <StatusMessage
              tone="success"
              title="Example recovered"
              action={
                <Button variant="ghost" onClick={() => setError(true)}>
                  Show error state
                </Button>
              }
            >
              This preview recovered immediately, without a simulated network
              delay.
            </StatusMessage>
          )}
        </div>
        <div className="skeleton-example">
          <h3>Loading layout preview</h3>
          <PageSkeleton />
        </div>
      </div>
    </GuideSection>
  );
}

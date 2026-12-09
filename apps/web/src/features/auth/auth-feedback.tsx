import { StatusMessage } from '@crm/ui';
export function AuthFeedback({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <div className="auth-feedback">
      <StatusMessage tone="error" title="Please try again">
        {error.message}
      </StatusMessage>
    </div>
  );
}

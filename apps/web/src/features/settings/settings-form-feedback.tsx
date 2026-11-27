import { Button, StatusMessage } from '@crm/ui';
import { AuthApiError } from '../auth/api';

export function SettingsFormFeedback({
  error,
  saved,
  reload,
}: {
  error: Error | null;
  saved: string | false;
  reload: () => void;
}) {
  return (
    <>
      {error && (
        <StatusMessage
          tone="error"
          title={
            error instanceof AuthApiError && error.code === 'SETTINGS_CONFLICT'
              ? 'These settings changed in another session'
              : 'Unable to save settings'
          }
          action={
            error instanceof AuthApiError &&
            error.code === 'SETTINGS_CONFLICT' ? (
              <Button variant="secondary" onClick={reload}>
                Discard draft and reload
              </Button>
            ) : undefined
          }
        >
          {error.message}
        </StatusMessage>
      )}
      {!error && saved && (
        <p role="status" className="settings-saved">
          {saved}
        </p>
      )}
    </>
  );
}

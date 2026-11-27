import { useQuery, useMutation } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
import { authSessionOptions } from '../auth/api';
import { usePreferencesStore } from '../appearance/preferences-store';
import { saveAppearance } from './api';
import { currentAccount, settingsSaved, useAccountSettings } from './queries';

export function AppearanceDefaults() {
  const auth = useQuery(authSessionOptions);
  return auth.data?.user ? (
    <AccountAppearanceDefaults
      key={auth.data.user.id}
      userId={auth.data.user.id}
    />
  ) : null;
}
function AccountAppearanceDefaults({ userId }: { userId: string }) {
  const settings = useAccountSettings();
  const action = useMutation({
    mutationFn: () => {
      if (!settings.data)
        throw new Error('Load your current account settings and try again.');
      const local = usePreferencesStore.getState();
      return saveAppearance({
        theme: local.theme,
        sidebarCollapsed: local.sidebarCollapsed,
        revision: settings.data.preferences.revision,
      });
    },
    onSuccess: (data) => {
      if (currentAccount(userId)) settingsSaved(userId, data);
    },
  });
  return (
    <section
      className="settings-section"
      aria-labelledby="appearance-defaults-heading"
    >
      <h2 id="appearance-defaults-heading">Account appearance defaults</h2>
      <p>
        Use your current choices when signing in on another device. Theme and
        layout controls still update this device immediately.
      </p>
      {settings.isError && (
        <StatusMessage
          tone="error"
          title="Account defaults unavailable"
          action={
            <Button onClick={() => void settings.refetch()}>Try again</Button>
          }
        >
          {settings.error.message}
        </StatusMessage>
      )}
      {action.isError && (
        <StatusMessage
          tone="error"
          title="Unable to save defaults"
          action={
            <Button
              onClick={() => {
                void settings.refetch().then(() => action.reset());
              }}
            >
              Reload account defaults
            </Button>
          }
        >
          {action.error.message}
        </StatusMessage>
      )}
      {action.isSuccess && (
        <p role="status" className="settings-saved">
          Appearance defaults saved
        </p>
      )}
      <Button
        variant="secondary"
        disabled={!settings.data || action.isPending}
        onClick={() => action.mutate()}
      >
        Save current choices as account defaults
      </Button>
    </section>
  );
}

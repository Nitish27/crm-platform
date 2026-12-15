import { Controller, useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import {
  preferencesInputSchema,
  type PreferencesInput,
  type AccountSettings,
} from '@crm/contracts';
import { Button, Label, Switch } from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { AuthApiError } from '../auth/api';
import { AccountSettingsAccess } from './account-settings-access';
import { SettingsFormFeedback } from './settings-form-feedback';
import { RegionalFields } from './regional-fields';
import { savePreferences } from './api';
import { currentAccount, settingsSaved } from './queries';

export function PreferencesPage() {
  return (
    <AccountSettingsAccess>
      {(props) => <PreferencesForm {...props} />}
    </AccountSettingsAccess>
  );
}
function PreferencesForm({
  userId,
  settings,
  reload,
}: {
  userId: string;
  settings: AccountSettings;
  reload: () => Promise<AccountSettings | undefined>;
}) {
  const values = ({ preferences: p }: AccountSettings): PreferencesInput => ({
    locale: p.locale,
    timeZone: p.timeZone,
    teamNotifications: p.teamNotifications,
    revision: p.revision,
  });
  const form = useForm<PreferencesInput>({
    resolver: zodResolver(preferencesInputSchema),
    defaultValues: values(settings),
  });
  const timeZone = useController({ name: 'timeZone', control: form.control });
  const action = useMutation({
    mutationFn: savePreferences,
    onSuccess: (data) => {
      if (!currentAccount(userId)) return;
      form.reset(values(data));
      settingsSaved(userId, data);
    },
    onError: (error) => {
      if (!(error instanceof AuthApiError)) return;
      for (const key of ['locale', 'timeZone', 'teamNotifications'] as const)
        if (error.fields?.[key]) {
          form.setError(
            key,
            { message: error.fields[key] },
            { shouldFocus: true },
          );
          break;
        }
    },
  });
  return (
    <div className="personal-settings-page">
      <PageHeader
        eyebrow="PERSONAL SETTINGS"
        title="Preferences"
        description="Your regional format and optional in-app notifications, across workspaces."
      />
      <section className="settings-section" aria-label="Your preferences">
        <form
          className="auth-form"
          noValidate
          onSubmit={form.handleSubmit((input) => action.mutate(input))}
        >
          <RegionalFields
            locale={form.register('locale')}
            timeZone={timeZone.field}
            localeError={form.formState.errors.locale?.message}
            timeZoneError={form.formState.errors.timeZone?.message}
          />
          <div className="setting-row">
            <div>
              <Label htmlFor="team-notifications">
                Team assignment notifications
              </Label>
              <p id="team-notifications-hint">
                Notify you here when a teammate adds you to a team. Existing
                notifications remain available.
              </p>
            </div>
            <Controller
              name="teamNotifications"
              control={form.control}
              render={({ field }) => (
                <Switch
                  id="team-notifications"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  ref={field.ref}
                  aria-describedby="team-notifications-hint"
                />
              )}
            />
          </div>
          <p className="ui-field-hint">
            Verification, password recovery, security and workspace invitation
            emails remain essential account messages.
          </p>
          <SettingsFormFeedback
            error={action.error}
            saved={action.isSuccess && 'Preferences saved'}
            reload={() => {
              void reload().then((data) => {
                if (data) {
                  form.reset(values(data));
                  action.reset();
                }
              });
            }}
          />
          <Button type="submit" disabled={action.isPending}>
            {action.isPending ? 'Saving preferences…' : 'Save preferences'}
          </Button>
        </form>
      </section>
    </div>
  );
}

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import {
  profileInputSchema,
  type ProfileInput,
  type AccountSettings,
} from '@crm/contracts';
import { Button } from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { AuthField } from '../auth/auth-field';
import { AuthApiError } from '../auth/api';
import { AccountSettingsAccess } from './account-settings-access';
import { SettingsFormFeedback } from './settings-form-feedback';
import { saveProfile } from './api';
import { currentAccount, settingsSaved } from './queries';

export function ProfilePage() {
  return (
    <AccountSettingsAccess>
      {(props) => <ProfileForm {...props} />}
    </AccountSettingsAccess>
  );
}
function ProfileForm({
  userId,
  settings,
  reload,
}: {
  userId: string;
  settings: AccountSettings;
  reload: () => Promise<AccountSettings | undefined>;
}) {
  const values = (data: AccountSettings) => ({
    name: data.profile.name,
    revision: data.profile.revision,
  });
  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileInputSchema),
    defaultValues: values(settings),
  });
  const action = useMutation({
    mutationFn: saveProfile,
    onSuccess: (data) => {
      if (!currentAccount(userId)) return;
      form.reset(values(data));
      settingsSaved(userId, data);
    },
    onError: (error) => {
      if (error instanceof AuthApiError && error.fields?.name)
        form.setError(
          'name',
          { message: error.fields.name },
          { shouldFocus: true },
        );
    },
  });
  return (
    <div className="personal-settings-page">
      <PageHeader
        eyebrow="PERSONAL SETTINGS"
        title="Profile"
        description="How your name appears to people in your workspaces."
      />
      <section className="settings-section" aria-label="Your profile">
        <form
          className="auth-form"
          noValidate
          onSubmit={form.handleSubmit((input) => action.mutate(input))}
        >
          <AuthField
            id="profile-name"
            label="Display name"
            maxLength={100}
            autoComplete="name"
            {...form.register('name')}
            error={form.formState.errors.name?.message}
          />
          <AuthField
            id="profile-email"
            label="Verified email address"
            type="email"
            readOnly
            value={settings.profile.email}
            hint="Your verified sign-in identity. Email changes are not available yet."
          />
          <SettingsFormFeedback
            error={action.error}
            saved={action.isSuccess && 'Profile saved'}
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
            {action.isPending ? 'Saving profile…' : 'Save profile'}
          </Button>
        </form>
      </section>
    </div>
  );
}

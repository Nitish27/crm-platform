import { useEffect } from 'react';
import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import {
  workspaceSettingsInputSchema,
  type WorkspaceSettingsInput,
} from '@crm/contracts';
import { Button, StatusMessage, toast } from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { AuthField } from '../auth/auth-field';
import { AuthApiError } from '../auth/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { refreshCollaboration } from '../collaboration/queries';
import { saveWorkspaceSettings, getWorkspaceSettings } from './api';
import { SettingsFormFeedback } from './settings-form-feedback';
import { RegionalFields } from './regional-fields';
import { WorkspaceDraft } from './workspace-draft';
import { currentAccount } from './queries';

type View = Awaited<ReturnType<typeof getWorkspaceSettings>>;
const values = (data: View): WorkspaceSettingsInput => ({
  name: data.name,
  slug: data.slug,
  timeZone: data.timeZone,
  defaultLocale: data.defaultLocale,
  revision: data.revision,
});
export function WorkspaceSettingsForm({
  context,
  settings,
  draft,
  scopeKey,
  reload,
}: {
  context: CollaborationContext;
  settings: View;
  draft: WorkspaceDraft;
  scopeKey: string;
  reload: () => Promise<View | undefined>;
}) {
  const canEdit = context.access.permissions.includes('organization.update');
  const form = useForm<WorkspaceSettingsInput>({
    resolver: zodResolver(workspaceSettingsInputSchema),
    defaultValues: draft.read(scopeKey) ?? values(settings),
  });
  useEffect(
    () => () => draft.save(scopeKey, form.getValues()),
    [draft, scopeKey, form],
  );
  const timeZone = useController({ name: 'timeZone', control: form.control });
  const action = useMutation({
    mutationFn: (input: WorkspaceSettingsInput) =>
      saveWorkspaceSettings(context, input),
    onSuccess: async (data) => {
      if (!currentAccount(context.userId)) return;
      form.reset(values(data));
      draft.save(scopeKey, values(data));
      toast.success('Workspace settings saved');
      await refreshCollaboration(context.userId);
    },
    onError: (error) => {
      if (!(error instanceof AuthApiError)) return;
      for (const key of ['name', 'slug', 'timeZone', 'defaultLocale'] as const)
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
        eyebrow="WORKSPACE SETTINGS"
        title="General"
        description="Your workspace identity and regional defaults. Personal regional preferences take precedence after you save them."
      />
      {!canEdit && (
        <StatusMessage title="Read-only workspace settings">
          Your role can view these settings. Ask an owner or administrator to
          make changes.
        </StatusMessage>
      )}
      <section className="settings-section" aria-label="General settings">
        <form
          className="auth-form"
          noValidate
          onSubmit={form.handleSubmit((input) => {
            if (canEdit) action.mutate(input);
          })}
        >
          <AuthField
            id="general-name"
            label="Workspace name"
            maxLength={120}
            {...form.register('name')}
            error={form.formState.errors.name?.message}
            disabled={!canEdit}
          />
          <AuthField
            id="general-slug"
            label="Workspace identifier"
            maxLength={80}
            autoCapitalize="none"
            spellCheck={false}
            {...form.register('slug')}
            error={form.formState.errors.slug?.message}
            disabled={!canEdit}
          />
          <RegionalFields
            workspace
            locale={form.register('defaultLocale')}
            timeZone={timeZone.field}
            localeError={form.formState.errors.defaultLocale?.message}
            timeZoneError={form.formState.errors.timeZone?.message}
            disabled={!canEdit}
          />
          <SettingsFormFeedback
            error={action.error}
            saved={false}
            reload={() => {
              void reload().then((data) => {
                if (data) {
                  form.reset(values(data));
                  draft.save(scopeKey, values(data));
                  action.reset();
                }
              });
            }}
          />
          {canEdit && (
            <Button type="submit" disabled={action.isPending}>
              {action.isPending
                ? 'Saving workspace settings…'
                : 'Save workspace settings'}
            </Button>
          )}
        </form>
      </section>
    </div>
  );
}

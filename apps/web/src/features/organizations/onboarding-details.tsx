import { useController, type UseFormReturn } from 'react-hook-form';
import type { OrganizationDetails } from '@crm/contracts';
import type { z } from 'zod';
import { organizationDetailsSchema } from '@crm/contracts';
import { Button } from '@crm/ui';
import { ArrowRight } from 'lucide-react';
import { AuthField } from '../auth/auth-field';
import { TimeZoneField } from '../settings/time-zone-field';

export type WorkspaceForm = UseFormReturn<
  z.input<typeof organizationDetailsSchema>,
  unknown,
  OrganizationDetails
>;
export function OnboardingDetails({
  form,
  onReview,
}: {
  form: WorkspaceForm;
  onReview: (input: OrganizationDetails) => void;
}) {
  const timeZone = useController({ name: 'timeZone', control: form.control });
  return (
    <form
      noValidate
      className="auth-form"
      onSubmit={form.handleSubmit(onReview)}
    >
      <AuthField
        id="workspace-name"
        label="Workspace name"
        autoComplete="organization"
        maxLength={120}
        placeholder="e.g. Northstar Studio"
        {...form.register('name')}
        error={form.formState.errors.name?.message}
      />
      <AuthField
        id="workspace-slug"
        label="Workspace identifier"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={80}
        placeholder="e.g. northstar-studio"
        hint="A unique name using letters, numbers, and hyphens. You can choose it independently of your workspace name."
        {...form.register('slug')}
        error={form.formState.errors.slug?.message}
      />
      <TimeZoneField
        id="workspace-timezone"
        label="Time zone"
        optional
        hint="We’ve selected your browser’s time zone. Choose another if your team works elsewhere."
        error={form.formState.errors.timeZone?.message}
        field={timeZone.field}
      />
      <Button type="submit" className="auth-submit">
        Review workspace <ArrowRight size={16} aria-hidden="true" />
      </Button>
    </form>
  );
}

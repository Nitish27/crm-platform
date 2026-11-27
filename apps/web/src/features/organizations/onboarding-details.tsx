import type { UseFormReturn } from 'react-hook-form';
import type { OrganizationDetails } from '@crm/contracts';
import type { z } from 'zod';
import { organizationDetailsSchema } from '@crm/contracts';
import { Button, Label } from '@crm/ui';
import { ArrowRight } from 'lucide-react';
import { AuthField } from '../auth/auth-field';

export type WorkspaceForm = UseFormReturn<
  z.input<typeof organizationDetailsSchema>,
  unknown,
  OrganizationDetails
>;
const timeZones = ['UTC', ...Intl.supportedValuesOf('timeZone')];
export function OnboardingDetails({
  form,
  onReview,
}: {
  form: WorkspaceForm;
  onReview: (input: OrganizationDetails) => void;
}) {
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
      <div className="auth-field">
        <Label htmlFor="workspace-timezone">
          Time zone <span className="field-optional">(optional)</span>
        </Label>
        <select
          id="workspace-timezone"
          className="workspace-select"
          {...form.register('timeZone')}
          aria-describedby="workspace-timezone-hint"
          aria-invalid={Boolean(form.formState.errors.timeZone)}
        >
          {timeZones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
        <p className="auth-field-hint" id="workspace-timezone-hint">
          We’ve selected your browser’s time zone. Choose another if your team
          works elsewhere.
        </p>
        {form.formState.errors.timeZone && (
          <p className="auth-field-error" role="alert">
            {form.formState.errors.timeZone.message}
          </p>
        )}
      </div>
      <Button type="submit" className="auth-submit">
        Review workspace <ArrowRight size={16} aria-hidden="true" />
      </Button>
    </form>
  );
}

import {
  accountSettingsSchema,
  workspaceSettingsSchema,
  workspaceHomeSchema,
  successSchema,
  type ProfileInput,
  type PreferencesInput,
  type AppearanceInput,
  type WorkspaceSettingsInput,
  type OptionalOnboardingStep,
} from '@crm/contracts';
import { authenticatedMutation, readApi } from '../auth/api';
import type { Scope } from '../collaboration/api';

export const getAccountSettings = (signal?: AbortSignal) =>
  readApi('settings/account', accountSettingsSchema, signal);
export const saveProfile = (input: ProfileInput) =>
  authenticatedMutation(
    'settings/profile',
    input,
    accountSettingsSchema,
    'PATCH',
  );
export const savePreferences = (input: PreferencesInput) =>
  authenticatedMutation(
    'settings/preferences',
    input,
    accountSettingsSchema,
    'PATCH',
  );
export const saveAppearance = (input: AppearanceInput) =>
  authenticatedMutation(
    'settings/appearance',
    input,
    accountSettingsSchema,
    'PATCH',
  );
const workspacePath = (scope: Scope) =>
  `organizations/${encodeURIComponent(scope.organizationId)}`;
export const getWorkspaceSettings = (scope: Scope, signal?: AbortSignal) =>
  readApi(`${workspacePath(scope)}/settings`, workspaceSettingsSchema, signal);
export const saveWorkspaceSettings = (
  scope: Scope,
  input: WorkspaceSettingsInput,
) =>
  authenticatedMutation(
    `${workspacePath(scope)}/settings`,
    input,
    workspaceSettingsSchema,
    'PATCH',
  );
export const getHome = (scope: Scope, signal?: AbortSignal) =>
  readApi(`${workspacePath(scope)}/home`, workspaceHomeSchema, signal);
export const setOnboardingSkipped = (
  scope: Scope,
  step: OptionalOnboardingStep,
  skip: boolean,
) =>
  authenticatedMutation(
    `${workspacePath(scope)}/onboarding/${step}`,
    {},
    successSchema,
    skip ? 'PUT' : 'DELETE',
  );

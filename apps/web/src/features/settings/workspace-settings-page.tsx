import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, StatusMessage } from '@crm/ui';
import { CollaborationAccess } from '../collaboration/collaboration-access';
import { useWorkspacePermissions } from '../collaboration/queries';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { workspaceSettingsOptions } from './queries';
import { SettingsLayout } from './settings-layout';
import { WorkspaceDraft } from './workspace-draft';
import { WorkspaceSettingsForm } from './workspace-settings-form';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { AuthApiError } from '../auth/api';

const draftScopeKey = (context: CollaborationContext) =>
  `${context.userId}:${context.organizationId}:${context.access.role.id}:${[...context.access.permissions].sort().join(',')}`;
export function WorkspaceSettingsPage() {
  const [draft] = useState(() => new WorkspaceDraft());
  const current = useWorkspacePermissions();
  const key = current.isSuccess
    ? `${current.scope.userId}:${current.scope.organizationId}:${current.data.role.id}:${[...current.data.permissions].sort().join(',')}`
    : current.error instanceof AuthApiError &&
        [403, 404].includes(current.error.status)
      ? `${current.scope.userId}:${current.scope.organizationId}:denied`
      : null;
  useEffect(() => {
    if (key) draft.retain(key);
  }, [key, draft]);
  return (
    <SettingsLayout>
      <CollaborationAccess permission="organization.read">
        {(context) => (
          <WorkspaceSettingsContent context={context} draft={draft} />
        )}
      </CollaborationAccess>
    </SettingsLayout>
  );
}
function WorkspaceSettingsContent({
  context,
  draft,
}: {
  context: CollaborationContext;
  draft: WorkspaceDraft;
}) {
  const settings = useQuery(workspaceSettingsOptions(context));
  if (settings.isPending) return <PageSkeleton />;
  if (settings.isError && !settings.data)
    return (
      <StatusMessage
        tone="error"
        title="Workspace settings unavailable"
        action={
          <Button onClick={() => void settings.refetch()}>Try again</Button>
        }
      >
        {settings.error.message}
      </StatusMessage>
    );
  return (
    <WorkspaceSettingsForm
      context={context}
      settings={settings.data}
      draft={draft}
      scopeKey={draftScopeKey(context)}
      reload={async () => {
        const result = await settings.refetch();
        return result.isSuccess ? result.data : undefined;
      }}
    />
  );
}

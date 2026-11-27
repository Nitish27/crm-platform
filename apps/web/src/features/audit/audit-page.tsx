import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AccountSettingsAccess } from '../settings/account-settings-access';
import { SettingsLayout } from '../settings/settings-layout';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { useDirectoryState } from '../collaboration/directory-state';
import {
  DirectoryPaging,
  DirectoryError,
} from '../collaboration/directory-controls';
import type { Scope } from '../collaboration/api';
import { organizationOptions } from '../organizations/queries';
import { AuditFilters, type AuditFiltersValue } from './audit-filters';
import { AuditList } from './audit-list';
import { getAudit } from './api';

export function WorkspaceAuditPage() {
  return (
    <SettingsLayout>
      <CollaborationAccess permission="audit.read">
        {(context) => <WorkspaceAudit context={context} />}
      </CollaborationAccess>
    </SettingsLayout>
  );
}
function WorkspaceAudit({ context }: { context: CollaborationContext }) {
  const workspace = useQuery(
    organizationOptions(context.userId, context.organizationId),
  );
  return (
    <AuditContent
      userId={context.userId}
      scope={context}
      workspace={workspace.data}
    />
  );
}
export function AccountActivityPage() {
  return (
    <AccountSettingsAccess>
      {({ userId }) => <AuditContent userId={userId} scope={null} />}
    </AccountSettingsAccess>
  );
}
function AuditContent({
  userId,
  scope,
  workspace,
}: {
  userId: string;
  scope: Scope | null;
  workspace?: { timeZone: string; defaultLocale: string } | undefined;
}) {
  const [filters, setFilters] = useState<AuditFiltersValue>({ q: '' });
  const paging = useDirectoryState();
  const query = useQuery({
    queryKey: scope
      ? [
          'tenant',
          userId,
          scope.organizationId,
          'audit',
          filters,
          paging.cursor ?? null,
        ]
      : ['account', userId, 'activity', filters, paging.cursor ?? null],
    queryFn: ({ signal }) =>
      getAudit(
        scope,
        { ...filters, ...(paging.cursor ? { cursor: paging.cursor } : {}) },
        signal,
      ),
    retry: false,
  });
  return (
    <div className="audit-page">
      <PageHeader
        eyebrow={scope ? 'WORKSPACE SETTINGS' : 'PERSONAL SETTINGS'}
        title={scope ? 'Audit history' : 'My activity'}
        description={
          scope
            ? 'Successful changes to this workspace, with the people and resources involved.'
            : 'Your account, security and personal settings history. Workspace changes live in their own audit history.'
        }
      />
      <AuditFilters
        workspace={Boolean(scope)}
        apply={(value) => {
          setFilters(value);
          paging.first();
        }}
      />
      {query.isPending ? (
        <PageSkeleton />
      ) : query.isError ? (
        <DirectoryError
          error={query.error}
          retry={() => void query.refetch()}
        />
      ) : (
        <>
          <p role="status" className="audit-total">
            {query.data.total} matching{' '}
            {query.data.total === 1 ? 'event' : 'events'}
          </p>
          <AuditList events={query.data.events} workspace={workspace} />
          <DirectoryPaging
            state={paging}
            nextCursor={query.data.nextCursor}
            label="Activity"
          />
        </>
      )}
      <p className="settings-footnote">
        History records successful changes. Failed attempts and delivery status
        are not represented here.
      </p>
    </div>
  );
}

import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Button, DialogClose, StatusMessage, toast } from '@crm/ui';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { PageHeader } from '../../app/components/page-header';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { AuthFeedback } from '../auth/auth-feedback';
import { useRegionalFormat } from '../settings/use-regional-format';
import { refreshAfterConflict, refreshCrm } from './queries';
import { CrmDialog } from './crm-dialog';
import { deleteRecord, recordPaths, type CrmKind } from './api';
import { RecordCustomFields } from '../directory/record-custom-fields';
import { RecordTimeline } from '../activities/record-timeline';
import { OwnerDialog, type Owner } from './record-owner';

const listRoutes = {
  company: '/companies',
  contact: '/contacts',
  lead: '/leads',
  deal: '/deals',
} as const;

function BackLink({
  kind,
  pipelineId,
}: {
  kind: CrmKind;
  pipelineId?: string | undefined;
}) {
  return (
    <Link
      to={listRoutes[kind]}
      search={pipelineId ? { pipelineId } : {}}
      className="collaboration-back-link"
    >
      <ArrowLeft size={15} aria-hidden="true" />
      All {recordPaths[kind]}
    </Link>
  );
}
export function DetailError({
  kind,
  retry,
}: {
  kind: CrmKind;
  retry: () => void;
}) {
  return (
    <div className="collaboration-page crm-page">
      <BackLink kind={kind} />
      <PageHeader
        title={kind[0]?.toUpperCase() + kind.slice(1) + ' unavailable'}
        description="Check your connection and workspace access."
      />
      <StatusMessage
        tone="error"
        title="Unable to open this record"
        action={<Button onClick={retry}>Try again</Button>}
      >
        This record could not be found or loaded in the current workspace.
      </StatusMessage>
    </div>
  );
}
export function RecordDetails({
  context,
  kind,
  record,
  name,
  edit,
  locked = false,
  extraActions,
  pipelineId,
  children,
}: {
  context: CollaborationContext;
  kind: CrmKind;
  name: string;
  edit: () => void;
  locked?: boolean;
  extraActions?: ReactNode;
  pipelineId?: string;
  record: {
    id: string;
    revision: number;
    updatedAt: string;
    owner: Owner | null;
  };
  children: ReactNode;
}) {
  const [removing, setRemoving] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const path = recordPaths[kind];
  const format = useRegionalFormat();
  useEffect(() => {
    document.querySelector<HTMLElement>('#main h1')?.focus();
  }, [record.id]);
  return (
    <div className="collaboration-page crm-page">
      <BackLink kind={kind} pipelineId={pipelineId} />
      <PageHeader
        title={name}
        description={`Updated ${format.date(record.updatedAt)} · ${format.timeZone}`}
        actions={
          <>
            {context.access.permissions.includes(`${path}.update`) &&
              !locked && (
                <Button
                  id={`crm-edit-${kind}`}
                  variant="secondary"
                  onClick={edit}
                >
                  <Pencil size={15} aria-hidden="true" />
                  Edit {kind}
                </Button>
              )}
            {extraActions}
            {!locked &&
              context.access.permissions.includes(`${path}.update`) &&
              context.access.permissions.includes('crm.assign') &&
              context.access.permissions.includes('members.read') && (
                <Button
                  id={`crm-owner-${kind}`}
                  variant="secondary"
                  onClick={() => setAssigning(true)}
                >
                  Change owner
                </Button>
              )}
            {context.access.permissions.includes(`${path}.delete`) &&
              !locked && (
                <Button
                  id={`crm-delete-${kind}`}
                  variant="ghost"
                  onClick={() => setRemoving(true)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Delete {kind}
                </Button>
              )}
          </>
        }
      />
      <section className="crm-record-panel" aria-label="Record details">
        {children}
      </section>
      {context.access.permissions.includes('directory.read') && (
        <RecordCustomFields
          key={'custom-fields-' + record.id}
          context={context}
          kind={kind}
          id={record.id}
          locked={locked}
        />
      )}
      {context.access.permissions.includes('activities.read') && (
        <RecordTimeline
          key={'timeline-' + record.id}
          context={context}
          record={{ kind, id: record.id }}
          name={name}
          revision={record.revision}
        />
      )}
      {assigning && (
        <OwnerDialog
          context={context}
          kind={kind}
          id={record.id}
          owner={record.owner}
          revision={record.revision}
          close={() => setAssigning(false)}
        />
      )}
      {removing && (
        <DeleteDialog
          key={'delete-' + record.id}
          context={context}
          kind={kind}
          id={record.id}
          name={name}
          revision={record.revision}
          close={() => setRemoving(false)}
        />
      )}
    </div>
  );
}
function DeleteDialog({
  context,
  kind,
  id,
  name,
  revision,
  close,
}: {
  context: CollaborationContext;
  kind: CrmKind;
  id: string;
  name: string;
  revision: number;
  close: () => void;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [originalRevision] = useState(revision);
  const path = recordPaths[kind];
  const action = useMutation({
    mutationFn: () => deleteRecord(context, path, id, originalRevision),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: () => {
      void refreshCrm(client, context);
    },
  });
  return (
    <CrmDialog
      title={`Delete ${kind}?`}
      description={`Permanently delete ${name} from this workspace.`}
      pending={action.isPending}
      returnFocus={`crm-delete-${kind}`}
      close={close}
    >
      <AuthFeedback error={action.error} />
      <div className="dialog-actions">
        <DialogClose asChild>
          <Button variant="secondary" disabled={action.isPending}>
            Cancel
          </Button>
        </DialogClose>
        <Button
          disabled={action.isPending}
          variant="destructive"
          onClick={() =>
            action.mutate(undefined, {
              onSuccess: () => {
                close();
                toast.success(
                  kind[0]?.toUpperCase() + kind.slice(1) + ' deleted',
                );
                void navigate({
                  to: listRoutes[kind],
                  search: {},
                  replace: true,
                });
              },
            })
          }
        >
          {action.isPending ? 'Deleting…' : `Delete ${kind}`}
        </Button>
      </div>
    </CrmDialog>
  );
}

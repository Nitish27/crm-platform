import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Button, DialogClose, toast } from '@crm/ui';
import type { DirectoryKind } from '@crm/contracts';
import type { RecordDraft } from '../../app/stores/shell-store';
import { ActivityForm } from '../activities/activity-form';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { recordTarget } from '../directory/record-target';
import { CompanyForm } from './company-form';
import { ContactForm } from './contact-form';
import { NEW_MENU_ID } from './creatable-records';
import { CrmDialog } from './crm-dialog';
import { DealForm } from './deal-form';
import { firstOpenStage } from './deal-format';
import { pipelinesOptions } from './deals-api';
import { LeadDrawer } from '../leads/lead-drawer';
import type { NewRecordProps } from './new-record';

/** Creates a record from any page without leaving it. */
export function QuickCreate({
  context,
  draft,
  close,
}: {
  context: CollaborationContext;
  draft: RecordDraft;
  close: () => void;
}) {
  const navigate = useNavigate();
  const added = (title: string, kind: DirectoryKind) => (id: string) =>
    toast.success(`${title} added`, {
      action: {
        label: 'Open',
        onClick: () => void navigate(recordTarget({ kind, id })),
      },
    });
  const form = {
    context,
    close,
    initialName: draft.name,
    returnFocus: NEW_MENU_ID,
  };
  switch (draft.kind) {
    case 'contact':
      return <ContactForm {...form} onAdded={added('Contact', 'contact')} />;
    case 'company':
      return <CompanyForm {...form} onAdded={added('Company', 'company')} />;
    case 'lead':
      return <LeadDrawer {...form} onAdded={added('Lead', 'lead')} />;
    case 'deal':
      return <NewDeal {...form} onAdded={added('Deal', 'deal')} />;
    case 'task':
      return (
        <ActivityForm
          context={context}
          close={close}
          kind="TASK"
          initial={{ title: draft.name, body: '' }}
          returnFocus={NEW_MENU_ID}
          onAdded={() => toast.success('Task added')}
        />
      );
  }
}

function NewDeal({
  context,
  close,
  ...form
}: { context: CollaborationContext; close: () => void } & NewRecordProps) {
  const result = useQuery(pipelinesOptions(context));
  const pipelines = result.data?.pipelines ?? [];
  const [pipeline] = pipelines;
  if (pipeline)
    return (
      <DealForm
        {...form}
        context={context}
        close={close}
        pipeline={pipeline}
        pipelines={pipelines}
        stageId={firstOpenStage(pipeline)}
      />
    );
  return (
    <CrmDialog
      title="Add deal"
      description={
        result.isPending
          ? 'Loading pipelines…'
          : result.isError
            ? result.error.message
            : 'Deals move through a pipeline, and this workspace has none yet.'
      }
      close={close}
      pending={false}
      returnFocus={NEW_MENU_ID}
    >
      <div className="dialog-actions">
        <DialogClose asChild>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
        {result.isError && (
          <Button onClick={() => void result.refetch()}>Try again</Button>
        )}
        {result.isSuccess && (
          <Button asChild onClick={close}>
            <Link to="/pipelines">Open pipelines</Link>
          </Button>
        )}
      </div>
    </CrmDialog>
  );
}

import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { Button, DialogClose, StatusMessage, toast } from '@crm/ui';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { AuthFeedback } from '../auth/auth-feedback';
import { useRegionalFormat } from '../settings/use-regional-format';
import {
  companyOptions,
  contactOptions,
  refreshAfterConflict,
  refreshCrm,
} from './queries';
import { CompanyForm } from './company-form';
import { ContactForm } from './contact-form';
import { CrmDialog } from './crm-dialog';
import { deleteRecord } from './api';

export function CompanyDetailsPage() {
  const { companyId } = useParams({ from: '/companies/$companyId' });
  return (
    <CollaborationAccess permission="companies.read">
      {(context) => (
        <CompanyDetails key={companyId} context={context} id={companyId} />
      )}
    </CollaborationAccess>
  );
}
export function ContactDetailsPage() {
  const { contactId } = useParams({ from: '/contacts/$contactId' });
  return (
    <CollaborationAccess permission="contacts.read">
      {(context) => (
        <ContactDetails key={contactId} context={context} id={contactId} />
      )}
    </CollaborationAccess>
  );
}
function CompanyDetails({
  context,
  id,
}: {
  context: CollaborationContext;
  id: string;
}) {
  const result = useQuery(companyOptions(context, id));
  const [editing, setEditing] = useState(false);
  if (result.isPending) return <PageSkeleton />;
  if (result.isError)
    return <DetailError kind="company" retry={() => void result.refetch()} />;
  const { company } = result.data;
  return (
    <RecordDetails
      kind="company"
      context={context}
      record={company}
      name={company.name}
      edit={() => setEditing(true)}
    >
      <dl className="crm-fields">
        <div>
          <dt>Industry</dt>
          <dd>{company.industry || '—'}</dd>
        </div>
        <div>
          <dt>Website</dt>
          <dd>{company.website || '—'}</dd>
        </div>
        {company.contactCount !== null && (
          <div>
            <dt>Linked contacts</dt>
            <dd>{company.contactCount}</dd>
          </div>
        )}
      </dl>
      {company.contactCount !== null &&
        context.access.permissions.includes('contacts.read') && (
          <Button asChild variant="secondary">
            <Link to="/contacts" search={{ companyId: id }}>
              View contacts
            </Link>
          </Button>
        )}
      {editing && (
        <CompanyForm
          context={context}
          company={company}
          close={() => setEditing(false)}
        />
      )}
    </RecordDetails>
  );
}
function ContactDetails({
  context,
  id,
}: {
  context: CollaborationContext;
  id: string;
}) {
  const result = useQuery(contactOptions(context, id));
  const [editing, setEditing] = useState(false);
  if (result.isPending) return <PageSkeleton />;
  if (result.isError)
    return <DetailError kind="contact" retry={() => void result.refetch()} />;
  const { contact } = result.data;
  const name = [contact.firstName, contact.lastName].filter(Boolean).join(' ');
  return (
    <RecordDetails
      kind="contact"
      context={context}
      record={contact}
      name={name}
      edit={() => setEditing(true)}
    >
      <dl className="crm-fields">
        <div>
          <dt>Email address</dt>
          <dd>{contact.email || '—'}</dd>
        </div>
        <div>
          <dt>Phone number</dt>
          <dd>{contact.phone || '—'}</dd>
        </div>
        <div>
          <dt>Job title</dt>
          <dd>{contact.title || '—'}</dd>
        </div>
        {context.access.permissions.includes('companies.read') && (
          <div>
            <dt>Company</dt>
            <dd>
              {contact.company ? (
                <Link
                  to="/companies/$companyId"
                  params={{ companyId: contact.company.id }}
                >
                  {contact.company.name}
                </Link>
              ) : (
                '—'
              )}
            </dd>
          </div>
        )}
      </dl>
      {editing && (
        <ContactForm
          context={context}
          contact={contact}
          close={() => setEditing(false)}
        />
      )}
    </RecordDetails>
  );
}
function BackLink({ kind }: { kind: 'company' | 'contact' }) {
  return (
    <Link
      to={kind === 'company' ? '/companies' : '/contacts'}
      search={{}}
      className="collaboration-back-link"
    >
      <ArrowLeft size={15} aria-hidden="true" />
      All {kind === 'company' ? 'companies' : 'contacts'}
    </Link>
  );
}
function DetailError({
  kind,
  retry,
}: {
  kind: 'company' | 'contact';
  retry: () => void;
}) {
  return (
    <div className="collaboration-page crm-page">
      <BackLink kind={kind} />
      <PageHeader
        title={
          kind === 'company' ? 'Company unavailable' : 'Contact unavailable'
        }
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
function RecordDetails({
  context,
  kind,
  record,
  name,
  edit,
  children,
}: {
  context: CollaborationContext;
  kind: 'company' | 'contact';
  name: string;
  edit: () => void;
  record: { id: string; revision: number; updatedAt: string };
  children: ReactNode;
}) {
  const [removing, setRemoving] = useState(false);
  const path = kind === 'company' ? 'companies' : 'contacts';
  const format = useRegionalFormat();
  useEffect(() => {
    document.querySelector<HTMLElement>('#main h1')?.focus();
  }, [record.id]);
  return (
    <div className="collaboration-page crm-page">
      <BackLink kind={kind} />
      <PageHeader
        title={name}
        description={`Updated ${format.date(record.updatedAt)} · ${format.timeZone}`}
        actions={
          <>
            {context.access.permissions.includes(`${path}.update`) && (
              <Button
                id={`crm-edit-${kind}`}
                variant="secondary"
                onClick={edit}
              >
                <Pencil size={15} aria-hidden="true" />
                Edit {kind}
              </Button>
            )}
            {context.access.permissions.includes(`${path}.delete`) && (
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
      {removing && (
        <DeleteDialog
          key={record.id}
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
  kind: 'company' | 'contact';
  id: string;
  name: string;
  revision: number;
  close: () => void;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [originalRevision] = useState(revision);
  const path = kind === 'company' ? 'companies' : 'contacts';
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
                  kind === 'company' ? 'Company deleted' : 'Contact deleted',
                );
                void navigate({
                  to: kind === 'company' ? '/companies' : '/contacts',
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

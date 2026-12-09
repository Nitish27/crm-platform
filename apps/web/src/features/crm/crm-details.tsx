import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { Button } from '@crm/ui';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { companyOptions, contactOptions } from './queries';
import { CompanyForm } from './company-form';
import { ContactForm } from './contact-form';
import { DetailError, RecordDetails } from './record-details';
import { OwnerField } from './record-owner';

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
        <OwnerField context={context} owner={company.owner} />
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
        <OwnerField context={context} owner={contact.owner} />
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

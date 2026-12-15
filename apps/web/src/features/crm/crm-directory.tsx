import { TableCell, TableRow } from '@crm/ui';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { CompanyView, ContactView, CrmOwnerFilter } from '@crm/contracts';
import { Link, useSearch } from '@tanstack/react-router';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { useDirectoryState } from '../collaboration/directory-state';
import { companiesOptions, companyOptions, contactsOptions } from './queries';
import { CompanyForm } from './company-form';
import { ContactForm } from './contact-form';

import { RecordDirectory, RecordsTable } from './record-directory';
import { OwnerFilter } from './record-filters';

export function CompaniesPage() {
  return (
    <CollaborationAccess permission="companies.read">
      {(context) => <CompaniesContent context={context} />}
    </CollaborationAccess>
  );
}
export function ContactsPage() {
  const { companyId } = useSearch({ from: '/contacts' });
  return (
    <CollaborationAccess permission="contacts.read">
      {(context) => (
        <ContactsContent
          key={companyId ?? 'all'}
          context={context}
          companyId={companyId}
        />
      )}
    </CollaborationAccess>
  );
}
function CompaniesContent({ context }: { context: CollaborationContext }) {
  const state = useDirectoryState();
  const [owner, setOwner] = useState<CrmOwnerFilter>();
  const showOwner = context.access.permissions.includes('members.read');
  const result = useQuery(
    companiesOptions(context, state.search, state.cursor, owner),
  );
  const [adding, setAdding] = useState(false);
  return (
    <>
      <RecordDirectory
        context={context}
        kind="company"
        state={state}
        result={result}
        onAdd={() => setAdding(true)}
        filters={
          <OwnerFilter
            value={owner}
            change={(value) => {
              state.first();
              setOwner(value);
            }}
          />
        }
        filtered={Boolean(owner)}
      >
        {result.data && (
          <RecordsTable
            label="Companies"
            columns={[
              'Company',
              'Industry',
              'Website',
              'Contacts',
              ...(showOwner ? ['Owner'] : []),
            ]}
          >
            {result.data.companies.map((company) => (
              <CompanyRow
                key={company.id}
                company={company}
                showOwner={showOwner}
              />
            ))}
          </RecordsTable>
        )}
      </RecordDirectory>
      {adding && (
        <CompanyForm context={context} close={() => setAdding(false)} />
      )}
    </>
  );
}
function ContactsContent({
  context,
  companyId,
}: {
  context: CollaborationContext;
  companyId: string | undefined;
}) {
  const state = useDirectoryState();
  const [owner, setOwner] = useState<CrmOwnerFilter>();
  const showOwner = context.access.permissions.includes('members.read');
  const result = useQuery(
    contactsOptions(context, state.search, state.cursor, companyId, owner),
  );
  const company = useQuery({
    ...companyOptions(context, companyId ?? ''),
    enabled: Boolean(
      companyId && context.access.permissions.includes('companies.read'),
    ),
  });
  const [adding, setAdding] = useState(false);
  return (
    <>
      <RecordDirectory
        context={context}
        kind="contact"
        state={state}
        result={result}
        onAdd={() => setAdding(true)}
        filters={
          <OwnerFilter
            value={owner}
            change={(value) => {
              state.first();
              setOwner(value);
            }}
          />
        }
        filtered={Boolean(owner)}
        companyFiltered={Boolean(companyId)}
        addPending={Boolean(companyId && !company.data)}
      >
        {result.data && (
          <RecordsTable
            label="Contacts"
            columns={[
              'Name',
              'Email',
              'Company',
              'Job title',
              ...(showOwner ? ['Owner'] : []),
            ]}
          >
            {result.data.contacts.map((contact) => (
              <ContactRow
                key={contact.id}
                contact={contact}
                showOwner={showOwner}
              />
            ))}
          </RecordsTable>
        )}
      </RecordDirectory>
      {adding && (
        <ContactForm
          context={context}
          initialCompany={company.data?.company}
          close={() => setAdding(false)}
        />
      )}
    </>
  );
}
function CompanyRow({
  company,
  showOwner,
}: {
  company: CompanyView;
  showOwner: boolean;
}) {
  return (
    <TableRow>
      <TableCell>
        <Link to="/companies/$companyId" params={{ companyId: company.id }}>
          {company.name}
        </Link>
      </TableCell>
      <TableCell>{company.industry || '—'}</TableCell>
      <TableCell>{company.website || '—'}</TableCell>
      <TableCell>{company.contactCount ?? '—'}</TableCell>
      {showOwner && (
        <TableCell>{company.owner?.name ?? 'Unassigned'}</TableCell>
      )}
    </TableRow>
  );
}
function ContactRow({
  contact,
  showOwner,
}: {
  contact: ContactView;
  showOwner: boolean;
}) {
  return (
    <TableRow>
      <TableCell>
        <Link to="/contacts/$contactId" params={{ contactId: contact.id }}>
          {contactName(contact)}
        </Link>
      </TableCell>
      <TableCell>{contact.email || '—'}</TableCell>
      <TableCell>{contact.company?.name ?? '—'}</TableCell>
      <TableCell>{contact.title || '—'}</TableCell>
      {showOwner && (
        <TableCell>{contact.owner?.name ?? 'Unassigned'}</TableCell>
      )}
    </TableRow>
  );
}
function contactName(contact: ContactView) {
  return [contact.firstName, contact.lastName].filter(Boolean).join(' ');
}

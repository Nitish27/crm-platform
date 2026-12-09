import { useState, type ReactNode } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { CompanyView, ContactView } from '@crm/contracts';
import { Link, useSearch } from '@tanstack/react-router';
import { Button, StatusMessage } from '@crm/ui';
import { Plus } from 'lucide-react';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import {
  DirectoryError,
  DirectoryPaging,
  DirectorySearch,
} from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { companiesOptions, companyOptions, contactsOptions } from './queries';
import { CompanyForm } from './company-form';
import { ContactForm } from './contact-form';

type DirectoryState = ReturnType<typeof useDirectoryState>;
type Page = { total: number; nextCursor: string | null };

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
  const result = useQuery(
    companiesOptions(context, state.search, state.cursor),
  );
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Directory
        context={context}
        kind="company"
        state={state}
        result={result}
        onAdd={() => setAdding(true)}
      >
        {result.data && (
          <RecordsTable
            label="Companies"
            columns={['Company', 'Industry', 'Website', 'Contacts']}
          >
            {result.data.companies.map((company) => (
              <CompanyRow key={company.id} company={company} />
            ))}
          </RecordsTable>
        )}
      </Directory>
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
  const result = useQuery(
    contactsOptions(context, state.search, state.cursor, companyId),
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
      <Directory
        context={context}
        kind="contact"
        state={state}
        result={result}
        onAdd={() => setAdding(true)}
        filtered={Boolean(companyId)}
        addPending={Boolean(companyId && !company.data)}
      >
        {result.data && (
          <RecordsTable
            label="Contacts"
            columns={['Name', 'Email', 'Company', 'Job title']}
          >
            {result.data.contacts.map((contact) => (
              <ContactRow key={contact.id} contact={contact} />
            ))}
          </RecordsTable>
        )}
      </Directory>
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
function Directory({
  context,
  kind,
  state,
  result,
  onAdd,
  filtered = false,
  addPending = false,
  children,
}: {
  context: CollaborationContext;
  kind: 'company' | 'contact';
  state: DirectoryState;
  result: UseQueryResult<Page>;
  onAdd: () => void;
  filtered?: boolean;
  addPending?: boolean;
  children: ReactNode;
}) {
  const companies = kind === 'company';
  const plural = companies ? 'companies' : 'contacts';
  const title = companies ? 'Companies' : 'Contacts';
  const canAdd = context.access.permissions.includes(
    companies ? 'companies.create' : 'contacts.create',
  );
  return (
    <div className="collaboration-page crm-page">
      <PageHeader
        title={title}
        description={
          companies
            ? `Keep company information organized in ${context.organizationName}.`
            : `Find and manage the people you work with in ${context.organizationName}.`
        }
        actions={
          canAdd && (
            <Button
              id={`crm-add-${kind}`}
              disabled={addPending}
              onClick={onAdd}
            >
              <Plus size={16} aria-hidden="true" />
              Add {kind}
            </Button>
          )
        }
      />
      {filtered && (
        <p className="crm-filter">
          Showing contacts linked to this company.{' '}
          <Link to="/contacts" search={{}}>
            Clear company filter
          </Link>
        </p>
      )}
      <DirectorySearch
        id={`crm-search-${plural}`}
        label={`Search ${plural}`}
        state={state}
      />
      {result.isPending ? (
        <PageSkeleton />
      ) : result.isError ? (
        <DirectoryError
          error={result.error}
          retry={() => (state.cursor ? state.first() : void result.refetch())}
        />
      ) : (
        <>
          <p className="workspace-result-count" role="status">
            {result.data.total} {result.data.total === 1 ? kind : plural}
          </p>
          {result.data.total === 0 ? (
            <StatusMessage
              title={
                state.search || filtered
                  ? `No matching ${plural}`
                  : `No ${plural} yet`
              }
            >
              {state.search || filtered
                ? 'Try a different search or clear the filter.'
                : canAdd
                  ? `Use Add ${kind} to create the first record.`
                  : `New ${plural} will appear here when a teammate adds them.`}
            </StatusMessage>
          ) : (
            children
          )}
          {(result.data.nextCursor || state.page > 1) && (
            <DirectoryPaging
              state={state}
              nextCursor={result.data.nextCursor}
              label={title}
            />
          )}
        </>
      )}
    </div>
  );
}
function RecordsTable({
  label,
  columns,
  children,
}: {
  label: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div
      className="collaboration-table-scroll"
      role="region"
      aria-label={label + ' results'}
      tabIndex={0}
    >
      <table className="collaboration-table crm-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function CompanyRow({ company }: { company: CompanyView }) {
  return (
    <tr>
      <td>
        <Link to="/companies/$companyId" params={{ companyId: company.id }}>
          {company.name}
        </Link>
      </td>
      <td>{company.industry || '—'}</td>
      <td>{company.website || '—'}</td>
      <td>{company.contactCount ?? '—'}</td>
    </tr>
  );
}
function ContactRow({ contact }: { contact: ContactView }) {
  return (
    <tr>
      <td>
        <Link to="/contacts/$contactId" params={{ contactId: contact.id }}>
          {contactName(contact)}
        </Link>
      </td>
      <td>{contact.email || '—'}</td>
      <td>{contact.company?.name ?? '—'}</td>
      <td>{contact.title || '—'}</td>
    </tr>
  );
}
function contactName(contact: ContactView) {
  return [contact.firstName, contact.lastName].filter(Boolean).join(' ');
}

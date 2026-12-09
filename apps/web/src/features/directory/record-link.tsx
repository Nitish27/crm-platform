import { Link } from '@tanstack/react-router';
import type { DirectoryRecord } from '@crm/contracts';

export function DirectoryRecordLink({
  record,
}: {
  record: Pick<DirectoryRecord, 'kind' | 'id' | 'name'>;
}) {
  switch (record.kind) {
    case 'lead':
      return (
        <Link to="/leads/$leadId" params={{ leadId: record.id }}>
          {record.name}
        </Link>
      );
    case 'contact':
      return (
        <Link to="/contacts/$contactId" params={{ contactId: record.id }}>
          {record.name}
        </Link>
      );
    case 'company':
      return (
        <Link to="/companies/$companyId" params={{ companyId: record.id }}>
          {record.name}
        </Link>
      );
    case 'deal':
      return (
        <Link to="/deals/$dealId" params={{ dealId: record.id }}>
          {record.name}
        </Link>
      );
  }
}

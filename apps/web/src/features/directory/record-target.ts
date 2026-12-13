import { linkOptions } from '@tanstack/react-router';
import type { DirectoryRecord } from '@crm/contracts';

/** Where a record of any kind opens. */
export function recordTarget({
  kind,
  id,
}: Pick<DirectoryRecord, 'kind' | 'id'>) {
  switch (kind) {
    case 'lead':
      return linkOptions({ to: '/leads/$leadId', params: { leadId: id } });
    case 'contact':
      return linkOptions({
        to: '/contacts/$contactId',
        params: { contactId: id },
      });
    case 'company':
      return linkOptions({
        to: '/companies/$companyId',
        params: { companyId: id },
      });
    case 'deal':
      return linkOptions({ to: '/deals/$dealId', params: { dealId: id } });
  }
}

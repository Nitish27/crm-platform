import { auditListSchema, type AuditQuery } from '@crm/contracts';
import { readApi } from '../auth/api';
import type { Scope } from '../collaboration/api';

export function getAudit(
  scope: Scope | null,
  filters: Omit<AuditQuery, 'limit'>,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ limit: '20' });
  for (const [key, value] of Object.entries(filters))
    if (value) params.set(key, value);
  const path = scope
    ? `organizations/${encodeURIComponent(scope.organizationId)}/audit`
    : 'settings/activity';
  return readApi(`${path}?${params}`, auditListSchema, signal);
}

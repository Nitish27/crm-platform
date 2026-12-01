import { z } from 'zod';

export const crmErrorCodeSchema = z.enum([
  'CRM_RECORD_CONFLICT',
  'COMPANY_HAS_CONTACTS',
]);
export type CrmErrorCode = z.infer<typeof crmErrorCodeSchema>;

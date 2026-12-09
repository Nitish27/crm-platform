import { z } from 'zod';

export const crmErrorCodeSchema = z.enum([
  'CRM_RECORD_CONFLICT',
  'COMPANY_HAS_CONTACTS',
  'LEAD_ALREADY_CONVERTED',
  'LEAD_NOT_QUALIFIED',
  'LEAD_COMPANY_REQUIRED',
  'PIPELINE_NAME_UNAVAILABLE',
  'PIPELINE_LIMIT',
  'PIPELINE_HAS_DEALS',
  'STAGE_HAS_DEALS',
]);
export type CrmErrorCode = z.infer<typeof crmErrorCodeSchema>;

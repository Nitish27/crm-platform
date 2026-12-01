import type { CrmErrorCode, LeadStatus } from '@crm/contracts';
import { SafeProblem } from '../common/safe-problem.js';

export function requireOpenLead(status: LeadStatus) {
  if (status === 'CONVERTED')
    throw new SafeProblem<CrmErrorCode>(
      'LEAD_ALREADY_CONVERTED',
      409,
      'This lead has already been converted.',
    );
}

import type { OrganizationErrorCode } from '@crm/contracts';
import { SafeProblem } from '../common/safe-problem.js';

const problems = {
  SLUG_UNAVAILABLE: {
    status: 409,
    detail: 'This workspace identifier is unavailable. Choose another.',
    fields: { slug: 'Choose a different workspace identifier.' },
  },
  WORKSPACE_REQUIRED: {
    status: 409,
    detail: 'Choose a workspace to continue.',
  },
  REQUEST_CONFLICT: {
    status: 409,
    detail:
      'This request was already used with different workspace details. Start a new workspace request.',
  },
};
export class OrganizationError extends SafeProblem<OrganizationErrorCode> {
  constructor(code: OrganizationErrorCode) {
    const problem = problems[code];
    super(
      code,
      problem.status,
      problem.detail,
      'fields' in problem ? problem.fields : undefined,
    );
  }
}

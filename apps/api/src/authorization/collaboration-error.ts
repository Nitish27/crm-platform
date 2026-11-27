import type { CollaborationErrorCode } from '@crm/contracts';
import { SafeProblem } from '../common/safe-problem.js';

const problems: Record<
  CollaborationErrorCode,
  { status: number; detail: string; fields?: Record<string, string> }
> = {
  FORBIDDEN: {
    status: 403,
    detail: 'You do not have permission to perform this action.',
  },
  ROLE_NOT_ASSIGNABLE: {
    status: 403,
    detail: 'Your role cannot manage this membership or assign that role.',
  },
  LAST_OWNER: {
    status: 409,
    detail:
      'This workspace must keep at least one owner. Assign another owner first.',
  },
  ALREADY_MEMBER: {
    status: 409,
    detail: 'This person is already a member of this workspace.',
  },
  INVITATION_PENDING: {
    status: 409,
    detail:
      'An invitation is already pending for this email. Use the invitation list to resend or revoke it.',
  },
  INVALID_INVITATION: {
    status: 400,
    detail:
      'This invitation is invalid, expired, revoked, or already accepted. Ask a workspace administrator for a new invitation.',
  },
  INVITATION_EMAIL_MISMATCH: {
    status: 403,
    detail:
      'Sign in with the verified email address this invitation was sent to.',
  },
  INVITATION_CLOSED: {
    status: 409,
    detail:
      'This invitation can no longer be changed. Refresh the invitation list.',
  },
  TEAM_NAME_UNAVAILABLE: {
    status: 409,
    detail: 'A team with this name already exists in the workspace.',
    fields: { name: 'Choose a different team name.' },
  },
};
export class CollaborationError extends SafeProblem<CollaborationErrorCode> {
  constructor(code: CollaborationErrorCode) {
    const problem = problems[code];
    super(code, problem.status, problem.detail, problem.fields);
  }
}

import { HttpException } from '@nestjs/common';
import type { AuthErrorCode } from '@crm/contracts';

const problems: Record<AuthErrorCode, { status: number; detail: string }> = {
  INVALID_INPUT: {
    status: 400,
    detail: 'Check the highlighted fields and try again.',
  },
  INVALID_CREDENTIALS: {
    status: 401,
    detail:
      'Email or password is incorrect, or this email has not been verified.',
  },
  AUTH_REQUIRED: { status: 401, detail: 'Sign in again to continue.' },
  INVALID_LINK: {
    status: 400,
    detail:
      'This link is invalid, expired, or has already been used. Request a new link.',
  },
  CSRF_FAILED: {
    status: 403,
    detail: 'Your security check expired. Refresh the page and try again.',
  },
  RATE_LIMITED: {
    status: 429,
    detail: 'Too many attempts. Please wait before trying again.',
  },
  SERVICE_UNAVAILABLE: {
    status: 503,
    detail: 'Account services are temporarily unavailable. Please try again.',
  },
};

export class AuthError extends HttpException {
  readonly detail: string;
  constructor(
    readonly code: AuthErrorCode,
    readonly fields?: Record<string, string>,
    readonly retryAfter?: number,
  ) {
    const problem = problems[code];
    super(problem.detail, problem.status);
    this.detail = problem.detail;
  }
}

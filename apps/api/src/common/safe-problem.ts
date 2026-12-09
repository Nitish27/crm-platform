import { HttpException } from '@nestjs/common';

/** Only curated application errors may expose details through ProblemFilter. */
export class SafeProblem<Code extends string = string> extends HttpException {
  constructor(
    readonly code: Code,
    status: number,
    readonly detail: string,
    readonly fields?: Record<string, string>,
    readonly retryAfter?: number,
  ) {
    super(detail, status);
  }
}

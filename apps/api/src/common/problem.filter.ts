import {
  Catch,
  HttpException,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { SafeProblem } from './safe-problem.js';

@Catch()
export class ProblemFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : 500;
    const title =
      status === 404
        ? 'Not found'
        : status === 400
          ? 'Bad request'
          : 'Request failed';
    const detail =
      status >= 500
        ? 'The request could not be completed. Please try again.'
        : status === 404
          ? 'The requested resource was not found.'
          : 'The request could not be accepted.';
    if (exception instanceof SafeProblem && exception.retryAfter)
      response.setHeader('Retry-After', exception.retryAfter);
    response
      .status(status)
      .type('application/problem+json')
      .json({
        type: 'about:blank',
        title,
        status,
        detail: exception instanceof SafeProblem ? exception.detail : detail,
        ...(exception instanceof SafeProblem
          ? {
              code: exception.code,
              ...(exception.fields ? { fields: exception.fields } : {}),
            }
          : {}),
        // Mounted routers shorten path; originalUrl preserves the full public route.
        instance: request.originalUrl.split('?')[0],
        requestId: String(request.id ?? randomUUID()),
      });
  }
}

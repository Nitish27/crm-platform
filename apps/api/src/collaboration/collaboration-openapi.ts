import { applyDecorators } from '@nestjs/common';
import {
  ApiBody,
  ApiHeader,
  ApiOperation,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import type { z } from 'zod';
import { successSchema } from '@crm/contracts';
import { apiSchema } from '../auth/auth-openapi.js';

export function CollaborationRead(
  summary: string,
  output: z.ZodType,
  paginated = false,
) {
  return applyDecorators(
    ApiOperation({ summary }),
    ApiResponse({ status: 200, schema: apiSchema(output) }),
    ...(paginated
      ? [
          ApiQuery({ name: 'q', required: false, type: String }),
          ApiQuery({ name: 'cursor', required: false, type: String }),
          ApiQuery({ name: 'limit', required: false, type: Number }),
        ]
      : []),
  );
}
export function CollaborationMutation(
  summary: string,
  input: z.ZodType,
  status = 200,
  output: z.ZodType = successSchema,
) {
  return applyDecorators(
    ApiOperation({
      summary,
      description:
        'Requires a verified account. Workspace administration also requires membership and the operation’s permission. Send JSON from the configured web origin with the current session-bound CSRF proof.',
    }),
    ApiHeader({ name: 'X-CSRF-Token', required: true }),
    ApiBody({ schema: apiSchema(input, 'input') }),
    ApiResponse({ status, schema: apiSchema(output) }),
    ApiResponse({
      status: 403,
      description: 'Permission, assignment or CSRF check denied.',
    }),
    ApiResponse({ status: 404, description: 'Missing or foreign resource.' }),
    ApiResponse({
      status: 409,
      description:
        'Ownership, membership or resource conflict. Safe Problem Details code.',
    }),
  );
}

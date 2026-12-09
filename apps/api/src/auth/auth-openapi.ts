import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { successSchema } from '@crm/contracts';
import { z } from 'zod';

type OpenApiSchema = Extract<
  Parameters<typeof ApiBody>[0],
  { schema: unknown }
>['schema'];

export function apiSchema(
  schema: z.ZodType,
  io: 'input' | 'output' = 'output',
): OpenApiSchema {
  return z.toJSONSchema(schema, { target: 'openapi-3.0', io }) as OpenApiSchema;
}
export function AuthMutation(
  summary: string,
  input: z.ZodType,
  status = 200,
  output: z.ZodType = successSchema,
) {
  return applyDecorators(
    ApiOperation({
      summary,
      description:
        'Send JSON from the configured web origin. Obtain the session-bound CSRF token from GET /auth/session. New passwords require 15–128 Unicode code points after NFC normalization.',
    }),
    ApiBody({ schema: apiSchema(input, 'input') }),
    ApiHeader({
      name: 'X-CSRF-Token',
      required: true,
      description:
        'The csrfToken from the current session response; cookies must accompany the request.',
    }),
    ApiResponse({ status, schema: apiSchema(output) }),
    ApiResponse({
      status: 400,
      description:
        'Invalid input or expired/used account link. Problem Details includes a safe code.',
    }),
    ApiResponse({
      status: 403,
      description:
        'Missing or invalid Origin, JSON content type, or CSRF proof.',
    }),
    ApiResponse({
      status: 429,
      description: 'Authentication rate limit exceeded. Respect Retry-After.',
    }),
  );
}

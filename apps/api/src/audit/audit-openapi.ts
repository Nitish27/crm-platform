import { applyDecorators } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { AUDIT_ACTIONS, auditListSchema } from '@crm/contracts';
import { CollaborationRead } from '../collaboration/collaboration-openapi.js';

export const AuditRead = (summary: string) =>
  applyDecorators(
    CollaborationRead(summary, auditListSchema, true),
    ApiQuery({
      name: 'action',
      required: false,
      enum: Object.keys(AUDIT_ACTIONS),
    }),
    ApiQuery({
      name: 'from',
      required: false,
      type: String,
      description: 'Inclusive ISO timestamp with time zone',
    }),
    ApiQuery({
      name: 'to',
      required: false,
      type: String,
      description: 'Inclusive ISO timestamp with time zone',
    }),
  );

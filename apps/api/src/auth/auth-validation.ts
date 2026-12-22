import type { z } from 'zod';
import { AuthError } from './auth-error.js';

export function validateInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? '');
    if (
      [
        'name',
        'email',
        'password',
        'token',
        'slug',
        'timeZone',
        'requestKey',
        'organizationId',
        'q',
        'cursor',
        'limit',
        'roleId',
        'description',
        'revision',
        'locale',
        'defaultLocale',
        'teamNotifications',
        'theme',
        'sidebarCollapsed',
        'action',
        'from',
        'to',
        'firstName',
        'lastName',
        'phone',
        'title',
        'companyId',
        'industry',
        'website',
        'companyName',
        'source',
        'status',
        'ownerMembershipId',
        'amount',
        'currency',
        'expectedCloseDate',
        'stages',
        'stageId',
        'pipelineId',
        'dueDate',
        'assigneeMembershipId',
        'body',
        'recordId',
        'recordKind',
        'taskState',
        'disqualification',
        'leads',
        'responseTargetMinutes',
        'sources',
        'reasons',
        'view',
        'queue',
        'sort',
        'excludeLeadId',
      ].includes(field) &&
      !fields[field]
    )
      fields[field] =
        issue.code === 'invalid_type'
          ? 'This field is required.'
          : issue.message;
  }
  throw new AuthError('INVALID_INPUT', fields);
}

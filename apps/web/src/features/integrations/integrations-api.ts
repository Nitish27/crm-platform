import { queryOptions } from '@tanstack/react-query';
import {
  aiEmailDraftResultSchema,
  emailTemplateResultSchema,
  integrationsOverviewSchema,
  meetingResultSchema,
  queuedEmailResultSchema,
  webhookTargetsSchema,
  type AiEmailDraftInput,
  type EmailTemplate,
  type QueueDraftEmail,
  type EmailTemplateInput,
  type MeetingInput,
  type MeetingView,
  type QueueEmail,
} from '@crm/contracts';
import { authenticatedMutation, readApi, readBlobApi } from '../auth/api';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { crmReadKey } from '../crm/queries';

const root = (context: CollaborationContext) =>
  `organizations/${encodeURIComponent(context.organizationId)}/integrations`;
const meetingPath = (context: CollaborationContext, id: string) =>
  root(context) + '/meetings/' + encodeURIComponent(id);
const key = (context: CollaborationContext) => [
  ...crmReadKey(context),
  [...context.access.permissions].sort().join(','),
];
export const integrationsOptions = (context: CollaborationContext) =>
  queryOptions({
    queryKey: [...key(context), 'integrations'],
    queryFn: ({ signal }) =>
      readApi(root(context), integrationsOverviewSchema, signal),
    refetchInterval: 5000,
    retry: false,
  });
export const webhookTargetsOptions = (context: CollaborationContext) =>
  queryOptions({
    queryKey: [...key(context), 'webhook-targets'],
    queryFn: ({ signal }) =>
      readApi(root(context) + '/webhook-targets', webhookTargetsSchema, signal),
    enabled: context.access.permissions.includes('webhooks.use'),
    retry: false,
  });
export const saveTemplate = (
  context: CollaborationContext,
  input: EmailTemplateInput,
  original?: EmailTemplate,
) =>
  original
    ? authenticatedMutation(
        root(context) + '/templates/' + encodeURIComponent(original.id),
        { ...input, revision: original.revision },
        emailTemplateResultSchema,
        'PATCH',
      )
    : authenticatedMutation(
        root(context) + '/templates',
        input,
        emailTemplateResultSchema,
      );
export const queueEmail = (context: CollaborationContext, input: QueueEmail) =>
  authenticatedMutation(
    root(context) + '/email',
    input,
    queuedEmailResultSchema,
  );
export const generateEmailDraft = (
  context: CollaborationContext,
  input: AiEmailDraftInput,
) =>
  authenticatedMutation(
    root(context) + '/email/draft',
    input,
    aiEmailDraftResultSchema,
  );
export const queueReviewedEmail = (
  context: CollaborationContext,
  input: QueueDraftEmail,
) =>
  authenticatedMutation(
    root(context) + '/email/reviewed',
    input,
    queuedEmailResultSchema,
  );
export const saveMeeting = (
  context: CollaborationContext,
  input: MeetingInput,
  original?: MeetingView,
) =>
  original
    ? authenticatedMutation(
        meetingPath(context, original.id),
        { ...input, revision: original.revision },
        meetingResultSchema,
        'PATCH',
      )
    : authenticatedMutation(
        root(context) + '/meetings',
        input,
        meetingResultSchema,
      );
export const cancelMeeting = (
  context: CollaborationContext,
  meeting: MeetingView,
) =>
  authenticatedMutation(
    meetingPath(context, meeting.id) + '/cancel',
    { revision: meeting.revision },
    meetingResultSchema,
    'PATCH',
  );
export const downloadMeeting = (context: CollaborationContext, id: string) =>
  readBlobApi(meetingPath(context, id) + '/ics', 'text/calendar');

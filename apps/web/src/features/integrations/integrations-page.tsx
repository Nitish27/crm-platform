import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type {
  EmailTemplate,
  IntegrationsOverview,
  MeetingView,
} from '@crm/contracts';
import { Button, StatusMessage, toast } from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { saveFile } from '../../app/download';
import { AuthFeedback } from '../auth/auth-feedback';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { useRegionalFormat } from '../settings/use-regional-format';
import { AiEmailComposer } from './ai-email-composer';
import { EmailComposer, TemplateEditor } from './email-editor';
import {
  cancelMeeting,
  downloadMeeting,
  integrationsOptions,
  webhookTargetsOptions,
} from './integrations-api';
import { MeetingEditor } from './meeting-editor';
import { MeetingRecapDialog } from './meeting-recap-dialog';
import '../reports/reports.css';
import './integrations.css';

const mailStatus = { QUEUED: 'Queued', SENT: 'Sent', FAILED: 'Failed' };
const webhookStatus = {
  QUEUED: 'Queued',
  DELIVERED: 'Delivered',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
};
const panels = ['Email', 'Calendar', 'Webhooks'] as const;
function canUseWebhooks(context: CollaborationContext) {
  return (
    context.access.permissions.includes('webhooks.use') &&
    context.access.permissions.includes('workflows.read')
  );
}

export function IntegrationsPage() {
  return (
    <CollaborationAccess permission="integrations.read">
      {(context) => <Integrations context={context} />}
    </CollaborationAccess>
  );
}

function Integrations({ context }: { context: CollaborationContext }) {
  const [panel, setPanel] = useState<(typeof panels)[number]>('Email');
  const query = useQuery(integrationsOptions(context));
  return (
    <div className="collaboration-page report-page integration-page">
      <PageHeader
        title="Integrations"
        description="Send templated email, schedule meetings, and track workflow deliveries."
      />
      <div
        className="report-actions"
        aria-label="Integration views"
        role="group"
      >
        {panels
          .filter((view) => view !== 'Webhooks' || canUseWebhooks(context))
          .map((view) => (
            <Button
              key={view}
              variant={panel === view ? 'default' : 'secondary'}
              aria-pressed={panel === view}
              onClick={() => setPanel(view)}
            >
              {view}
            </Button>
          ))}
      </div>
      {query.isPending && <PageSkeleton />}
      {query.isError && (
        <StatusMessage
          tone="error"
          title="Unable to load integrations"
          action={
            <Button onClick={() => void query.refetch()}>Try again</Button>
          }
        >
          {query.error.message}
        </StatusMessage>
      )}
      {query.isSuccess && (
        <>
          {panel === 'Email' && (
            <EmailSection context={context} data={query.data} />
          )}
          {panel === 'Calendar' && (
            <CalendarSection context={context} meetings={query.data.meetings} />
          )}
          {panel === 'Webhooks' && (
            <WebhooksSection
              context={context}
              deliveries={query.data.deliveries}
            />
          )}
        </>
      )}
    </div>
  );
}

function EmailSection({
  context,
  data,
}: {
  context: CollaborationContext;
  data: IntegrationsOverview;
}) {
  const [editor, setEditor] = useState<{
    template: EmailTemplate | null;
  } | null>(null);
  const [compose, setCompose] = useState(false);
  const [composeWithAi, setComposeWithAi] = useState(false);
  const canManage = context.access.permissions.includes('integrations.manage');
  const canDraft =
    canManage && context.access.permissions.includes('contacts.read');
  const format = useRegionalFormat();
  return (
    <>
      <section
        className="report-section"
        aria-labelledby="integrations-templates"
      >
        <div className="report-between">
          <h2 id="integrations-templates">Email templates</h2>
          {canManage && (
            <div className="report-actions">
              <Button
                id="new-email-template"
                variant="secondary"
                onClick={() => setEditor({ template: null })}
              >
                New template
              </Button>
              {context.access.permissions.includes('contacts.read') && (
                <Button
                  id="compose-contact-email"
                  disabled={!data.templates.length}
                  onClick={() => setCompose(true)}
                >
                  Compose email
                </Button>
              )}
              {canDraft && data.aiEmailAvailable && (
                <Button
                  id="compose-ai-email"
                  variant="secondary"
                  onClick={() => setComposeWithAi(true)}
                >
                  Draft with AI
                </Button>
              )}
            </div>
          )}
        </div>
        {canDraft && data.aiEmailAvailable === false && (
          <p className="report-note">
            AI drafting is available when a model is configured for this
            workspace.
          </p>
        )}
        {!data.templates.length ? (
          <p>No email templates yet.</p>
        ) : (
          <ul className="report-list integration-list">
            {data.templates.map((template) => (
              <li key={template.id} className="report-panel report-between">
                <div>
                  <h3>{template.name}</h3>
                  <p className="report-note">{template.subject}</p>
                </div>
                {canManage && (
                  <Button
                    id={'template-' + template.id}
                    variant="secondary"
                    onClick={() => setEditor({ template })}
                  >
                    Edit template
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section
        className="report-section"
        aria-labelledby="integrations-messages"
      >
        <h2 id="integrations-messages">Recent email</h2>
        {!data.messages.length ? (
          <p>No contact email deliveries yet.</p>
        ) : (
          <ul className="report-list">
            {data.messages.map((message) => (
              <li key={message.id} className="report-panel report-between">
                <div>
                  <strong>
                    {data.templates.find(({ id }) => id === message.templateId)
                      ?.name ??
                      (message.templateId ? 'Contact email' : 'Reviewed email')}
                  </strong>
                  <p className="report-note">
                    {format.date(message.createdAt)} ·{' '}
                    <Link
                      to="/contacts/$contactId"
                      params={{ contactId: message.contactId }}
                    >
                      Open contact
                    </Link>
                  </p>
                </div>
                <span>{mailStatus[message.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {editor && (
        <TemplateEditor
          context={context}
          original={editor.template}
          close={() => setEditor(null)}
        />
      )}
      {composeWithAi && (
        <AiEmailComposer
          context={context}
          close={() => setComposeWithAi(false)}
        />
      )}
      {compose && (
        <EmailComposer
          context={context}
          templates={data.templates}
          close={() => setCompose(false)}
        />
      )}
    </>
  );
}

function CalendarSection({
  context,
  meetings,
}: {
  context: CollaborationContext;
  meetings: MeetingView[];
}) {
  const [edit, setEdit] = useState<{ meeting: MeetingView | null } | null>(
    null,
  );
  const [cancelling, setCancelling] = useState<MeetingView | null>(null);
  const [recapId, setRecapId] = useState<string | null>(null);
  const recapMeeting = meetings.find(({ id }) => id === recapId);
  const canReadRecap = context.access.permissions.includes('contacts.read');
  const format = useRegionalFormat();
  const client = useQueryClient();
  const canManage = context.access.permissions.includes('integrations.manage');
  const download = useMutation({
    mutationFn: (id: string) => downloadMeeting(context, id),
  });
  const cancel = useMutation({
    mutationFn: (meeting: MeetingView) => cancelMeeting(context, meeting),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async () => {
      await refreshCrm(client, context);
      setCancelling(null);
      toast.success('Meeting cancelled');
    },
  });
  return (
    <section className="report-section" aria-labelledby="integrations-calendar">
      <div className="report-between">
        <h2 id="integrations-calendar">Meetings</h2>
        {canManage && (
          <Button
            id="new-calendar-meeting"
            onClick={() => setEdit({ meeting: null })}
          >
            Schedule meeting
          </Button>
        )}
      </div>
      {!meetings.length ? (
        <p>No meetings scheduled yet.</p>
      ) : (
        <ul className="report-list integration-list">
          {meetings.map((meeting) => (
            <li key={meeting.id} className="report-panel report-between">
              <div>
                <h3>{meeting.title}</h3>
                <p className="report-note">
                  {format.date(meeting.startsAt)} through{' '}
                  {format.date(meeting.endsAt)}
                  {meeting.cancelledAt && ' · Cancelled'}
                </p>
                {meeting.contactId && (
                  <Link
                    to="/contacts/$contactId"
                    params={{ contactId: meeting.contactId }}
                  >
                    Open contact
                  </Link>
                )}
              </div>
              <div className="report-actions">
                <Button
                  variant="secondary"
                  disabled={download.isPending}
                  onClick={() =>
                    download.mutate(meeting.id, {
                      onSuccess: (blob) => saveFile(blob, 'crm-meeting.ics'),
                    })
                  }
                >
                  Download .ics
                </Button>
                {canReadRecap &&
                  (meeting.hasRecap || meeting.canDraftRecap) && (
                    <Button
                      id={'recap-meeting-' + meeting.id}
                      variant="secondary"
                      onClick={() => setRecapId(meeting.id)}
                    >
                      Meeting recap
                    </Button>
                  )}
                {canManage && !meeting.cancelledAt && (
                  <>
                    <Button
                      id={'meeting-' + meeting.id}
                      variant="secondary"
                      onClick={() => setEdit({ meeting })}
                    >
                      Edit meeting
                    </Button>
                    <Button
                      id={'cancel-meeting-' + meeting.id}
                      variant="ghost"
                      onClick={() => setCancelling(meeting)}
                    >
                      Cancel meeting
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <AuthFeedback error={download.error} />
      {edit && (
        <MeetingEditor
          context={context}
          original={edit.meeting}
          close={() => setEdit(null)}
        />
      )}
      {recapMeeting && canReadRecap && (
        <MeetingRecapDialog
          context={context}
          meeting={recapMeeting}
          close={() => setRecapId(null)}
        />
      )}
      {cancelling && (
        <CrmDialog
          title="Cancel meeting"
          description={`Mark ${cancelling.title} as cancelled?`}
          close={() => setCancelling(null)}
          pending={cancel.isPending}
          returnFocus={'cancel-meeting-' + cancelling.id}
        >
          <AuthFeedback error={cancel.error} />
          <div className="report-actions">
            <Button
              variant="secondary"
              disabled={cancel.isPending}
              onClick={() => setCancelling(null)}
            >
              Keep meeting
            </Button>
            <Button
              variant="destructive"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate(cancelling)}
            >
              Confirm cancellation
            </Button>
          </div>
        </CrmDialog>
      )}
    </section>
  );
}

function WebhooksSection({
  context,
  deliveries,
}: {
  context: CollaborationContext;
  deliveries: IntegrationsOverview['deliveries'];
}) {
  const targets = useQuery(webhookTargetsOptions(context));
  const format = useRegionalFormat();
  return (
    <section className="report-section" aria-labelledby="integrations-webhooks">
      <h2 id="integrations-webhooks">Webhook destinations</h2>
      {targets.isPending && <p role="status">Loading destinations…</p>}
      {targets.isError && (
        <StatusMessage tone="error" title="Unable to load destinations">
          {targets.error.message}
        </StatusMessage>
      )}
      {targets.isSuccess &&
        (targets.data.targets.length ? (
          <ul className="report-list">
            {targets.data.targets.map((target) => (
              <li className="report-panel" key={target.key}>
                {target.label}
              </li>
            ))}
          </ul>
        ) : (
          <p>No destinations configured for this workspace.</p>
        ))}
      <h2>Recent webhook deliveries</h2>
      {!deliveries.length ? (
        <p>No deliveries yet.</p>
      ) : (
        <ul className="report-list">
          {deliveries.map((delivery) => (
            <li className="report-panel report-between" key={delivery.id}>
              <div>
                <strong>
                  {targets.data?.targets.find(
                    ({ key }) => key === delivery.targetKey,
                  )?.label ?? delivery.targetKey}
                </strong>
                <p className="report-note">
                  {format.date(delivery.createdAt)} · {delivery.attempts}{' '}
                  {delivery.attempts === 1 ? 'attempt' : 'attempts'}
                </p>
                <Link
                  to="/workflows/$workflowId"
                  params={{ workflowId: delivery.workflowId }}
                >
                  Open workflow
                </Link>
              </div>
              <span>{webhookStatus[delivery.status]}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

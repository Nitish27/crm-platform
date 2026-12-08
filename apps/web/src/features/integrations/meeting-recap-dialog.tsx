import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MAX_MEETING_AUDIO_BYTES,
  MAX_MEETING_TRANSCRIPT,
  meetingRecapApprovalSchema,
  meetingRecapInputSchema,
  type MeetingRecapApproval,
  type MeetingRecapInput,
  type MeetingSummary,
  type MeetingView,
} from '@crm/contracts';
import { Button, Label, StatusMessage, toast } from '@crm/ui';
import { readBase64File } from '../../app/read-base64-file';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { useRegionalFormat } from '../settings/use-regional-format';
import {
  approveMeetingRecap,
  draftMeetingRecap,
  meetingRecapOptions,
  transcribeMeeting,
} from './integrations-api';

function recapBody(summary: MeetingSummary) {
  const sections = [
    ['Key points', summary.keyPoints],
    ['Decisions', summary.decisions],
    ['Action items', summary.actionItems],
  ] as const;
  return [
    summary.overview,
    ...sections.flatMap(([label, points]) =>
      points.length
        ? [label + '\n' + points.map((point) => '- ' + point).join('\n')]
        : [],
    ),
  ].join('\n\n');
}

export function MeetingRecapDialog({
  context,
  meeting,
  close,
}: {
  context: CollaborationContext;
  meeting: MeetingView;
  close: () => void;
}) {
  const client = useQueryClient();
  const format = useRegionalFormat();
  const state = useQuery(meetingRecapOptions(context, meeting.id));
  const [mode, setMode] = useState<'source' | 'review'>();
  const [transcript, setTranscript] = useState('');
  const [file, setFile] = useState<File>();
  const [draft, setDraft] = useState<MeetingRecapApproval>();
  const [validation, setValidation] = useState('');
  const reload = (error: Error) => refreshAfterConflict(client, context, error);
  const transcribe = useMutation({
    mutationFn: async ({
      selected,
      revision,
    }: {
      selected: File;
      revision: number;
    }) => {
      if (!selected.size || selected.size > MAX_MEETING_AUDIO_BYTES)
        throw new Error('Choose a non-empty MP3 or WAV up to 4 MiB.');
      return transcribeMeeting(context, meeting.id, {
        revision,
        audio: await readBase64File(selected),
      });
    },
    onSuccess: (result) => setTranscript(result.transcript),
    onError: reload,
  });
  const generate = useMutation({
    mutationFn: (input: MeetingRecapInput) =>
      draftMeetingRecap(context, meeting.id, input),
    onSuccess: ({ draftId, summary }, { revision }) => {
      setDraft({
        draftId,
        revision,
        title: summary.title,
        body: recapBody(summary),
      });
      setFile(undefined);
      transcribe.reset();
      setMode('review');
    },
    onError: reload,
  });
  const approve = useMutation({
    mutationFn: (input: MeetingRecapApproval) =>
      approveMeetingRecap(context, meeting.id, input),
    onSuccess: async () => {
      await refreshCrm(client, context);
      close();
      toast.success('Meeting recap saved');
    },
    onError: reload,
  });
  const pending =
    transcribe.isPending || generate.isPending || approve.isPending;
  const reviewing = mode === 'review' && Boolean(draft);
  useEffect(() => {
    if (reviewing) document.getElementById('meeting-recap-title')?.focus();
  }, [reviewing]);
  const available = Boolean(state.data?.available && meeting.canDraftRecap);
  const recap = state.data?.recap;

  return (
    <CrmDialog
      title={reviewing ? 'Review meeting recap' : 'Meeting recap'}
      description={meeting.title}
      returnFocus={'recap-meeting-' + meeting.id}
      pending={pending}
      close={close}
    >
      {state.isPending ? (
        <PageSkeleton />
      ) : state.isError ? (
        <StatusMessage
          tone="error"
          title="Unable to load the meeting recap"
          action={
            <Button onClick={() => void state.refetch()}>Try again</Button>
          }
        >
          {state.error.message}
        </StatusMessage>
      ) : reviewing && draft ? (
        <form
          key="review"
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending || draft.revision !== meeting.revision) return;
            const input = meetingRecapApprovalSchema.safeParse(draft);
            if (!input.success) {
              setValidation('Enter a title and plain-text recap.');
              return;
            }
            setValidation('');
            approve.mutate(input.data);
          }}
        >
          {draft.revision !== meeting.revision && !approve.isPending && (
            <p role="status">
              The meeting changed. Generate a new recap for the current meeting.
            </p>
          )}
          <AuthField
            id="meeting-recap-title"
            label="Recap title"
            maxLength={140}
            required
            disabled={pending}
            value={draft.title}
            onChange={(event) =>
              setDraft({ ...draft, title: event.currentTarget.value })
            }
          />
          <div className="report-field">
            <Label htmlFor="meeting-recap-body">Recap text</Label>
            <textarea
              id="meeting-recap-body"
              className="ui-input activity-textarea"
              rows={8}
              maxLength={8000}
              required
              disabled={pending}
              value={draft.body}
              onChange={(event) =>
                setDraft({ ...draft, body: event.currentTarget.value })
              }
            />
          </div>
          <AuthFeedback error={approve.error} />
          {validation && (
            <StatusMessage tone="error" title="Check the recap">
              {validation}
            </StatusMessage>
          )}
          <div className="report-actions">
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => {
                setValidation('');
                setMode('source');
              }}
            >
              Back to transcript
            </Button>
            <Button
              type="submit"
              disabled={pending || draft.revision !== meeting.revision}
            >
              {approve.isPending ? 'Saving…' : 'Save recap'}
            </Button>
          </div>
        </form>
      ) : recap && mode !== 'source' ? (
        <>
          <section
            className="report-panel email-preview"
            aria-label="Saved recap"
          >
            <h3>{recap.title}</h3>
            <p className="report-note">
              {format.date(recap.savedAt)}
              {meeting.revision !== recap.revision &&
                ' · Meeting changed since this recap'}
            </p>
            <p>{recap.body}</p>
          </section>
          <div className="report-actions">
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
            {available && (
              <Button onClick={() => setMode('source')}>Draft new recap</Button>
            )}
          </div>
        </>
      ) : available ? (
        <form
          key="source"
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            const input = meetingRecapInputSchema.safeParse({
              revision: meeting.revision,
              transcript,
            });
            if (!input.success) {
              setValidation('Enter 30 to 16,000 characters of plain text.');
              return;
            }
            setValidation('');
            approve.reset();
            generate.mutate(input.data);
          }}
        >
          <p className="report-note">
            Selected audio or transcript text is sent to the configured AI
            provider when you use it. Use material you have permission to share.
          </p>
          <AuthField
            id="meeting-audio"
            label="Audio clip (optional)"
            type="file"
            accept=".mp3,.wav"
            hint="MP3 or WAV up to 4 MiB."
            disabled={pending}
            onChange={(event) => setFile(event.currentTarget.files?.[0])}
          />
          {file && (
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() =>
                transcribe.mutate({
                  selected: file,
                  revision: meeting.revision,
                })
              }
            >
              {transcribe.isPending
                ? 'Transcribing…'
                : transcript
                  ? 'Replace transcript from audio'
                  : 'Transcribe audio'}
            </Button>
          )}
          <div className="report-field">
            <Label htmlFor="meeting-transcript">Transcript</Label>
            <textarea
              id="meeting-transcript"
              className="ui-input activity-textarea"
              rows={7}
              value={transcript}
              maxLength={MAX_MEETING_TRANSCRIPT}
              minLength={30}
              required
              disabled={pending}
              onChange={(event) => setTranscript(event.currentTarget.value)}
            />
          </div>
          <AuthFeedback error={transcribe.error ?? generate.error} />
          {validation && (
            <StatusMessage tone="error" title="Check the transcript">
              {validation}
            </StatusMessage>
          )}
          <div className="report-actions">
            <Button variant="secondary" onClick={close} disabled={pending}>
              Cancel
            </Button>
            {draft && (
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => {
                  setValidation('');
                  setMode('review');
                }}
              >
                Return to draft
              </Button>
            )}
            <Button type="submit" disabled={pending}>
              {generate.isPending ? 'Generating…' : 'Generate recap'}
            </Button>
          </div>
        </form>
      ) : (
        <StatusMessage title="Recap unavailable">
          Meeting intelligence is available for completed meetings in enabled
          workspaces.
        </StatusMessage>
      )}
    </CrmDialog>
  );
}

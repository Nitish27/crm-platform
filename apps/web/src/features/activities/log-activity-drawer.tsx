import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  CheckboxField,
  DateField,
  Dialog,
  DialogClose,
  DialogDescription,
  DialogTitle,
  Field,
  Input,
  Segmented,
  SheetContent,
  TextareaField,
  TextField,
  toast,
} from '@crm/ui';
import {
  ACTIVITY_LABELS,
  ACTIVITY_OUTCOME_LABELS,
  ATTACHMENT_ACCEPT,
  CALL_DIRECTION_LABELS,
  CALL_OUTCOMES,
  MAX_ACTIVITY_MINUTES,
  MAX_ATTACHMENT_BYTES,
  MEETING_OUTCOMES,
  activityInputSchema,
  activityUpdateSchema,
  callDirectionSchema,
  type ActivityOutcome,
  type ActivityRecord,
  type ActivityView,
  type CallDirection,
} from '@crm/contracts';
import { readBase64File } from '../../app/read-base64-file';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { recordKinds } from '../directory/record-kinds';
import { useRegionalFormat } from '../settings/use-regional-format';
import {
  addDays,
  isoToZonedInput,
  zonedDay,
  zonedInputToIso,
} from './activity-time';
import { createActivity, updateActivity, uploadActivity } from './api';
import { RecordPicker } from './record-picker';

export type LogKind = 'CALL' | 'MEETING' | 'NOTE' | 'FILE';
const kinds: LogKind[] = ['CALL', 'MEETING', 'NOTE', 'FILE'];
const firstOutcome = { CALL: 'CONNECTED', MEETING: 'HELD' } as const;
const submitLabels: Record<LogKind, string> = {
  CALL: 'Log call',
  MEETING: 'Log meeting',
  NOTE: 'Add note',
  FILE: 'Upload file',
};
const placeholders = {
  CALL: 'What was discussed? What happens next?',
  MEETING: 'Who attended, and what was agreed?',
} as const;
/** The fields that can be wrong, from top to bottom. */
const order = [
  'record',
  'title',
  'occurredAt',
  'durationMinutes',
  'body',
  'followUp.title',
  'followUp.dueDate',
  'file',
];
const MINUTE = 60_000;
const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * MINUTE).toISOString();
const wholeInput = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** A record with the name the drawer shows for it. */
export type NamedRecord = ActivityRecord & { name: string };

/**
 * Logs a call, meeting, note or file beside the page, or edits one.
 * Only the fields scroll; the type, title and buttons stay in view.
 */
export function LogActivityDrawer({
  context,
  kind: startKind,
  record: fixedRecord,
  activity,
  returnFocus,
  close,
}: {
  context: CollaborationContext;
  kind: LogKind;
  /** The record it is logged on, when the drawer opens from one. */
  record?: NamedRecord | undefined;
  /** The entry being edited. */
  activity?: ActivityView | undefined;
  returnFocus: string;
  close: () => void;
}) {
  const client = useQueryClient();
  const format = useRegionalFormat();
  const zone = format.timeZone;
  const [kind, setKind] = useState<LogKind>(startKind);
  const known = activity?.record ?? fixedRecord;
  // Only the kind and ID are sent; the name is for display.
  const [record, setRecord] = useState<ActivityRecord | null>(
    known ? { kind: known.kind, id: known.id } : null,
  );
  const [title, setTitle] = useState(activity?.title ?? '');
  const [body, setBody] = useState(activity?.body ?? '');
  const [outcome, setOutcome] = useState<ActivityOutcome>(
    activity?.outcome ??
      (startKind === 'MEETING' ? firstOutcome.MEETING : firstOutcome.CALL),
  );
  const [direction, setDirection] = useState<CallDirection>(
    activity?.direction ?? 'OUTBOUND',
  );
  const [when, setWhen] = useState(
    isoToZonedInput(activity?.occurredAt ?? new Date().toISOString(), zone),
  );
  const [length, setLength] = useState(
    activity?.durationMinutes === null || !activity
      ? ''
      : String(activity.durationMinutes),
  );
  const today = zonedDay(new Date().toISOString(), zone);
  const [following, setFollowing] = useState(false);
  const [followTitle, setFollowTitle] = useState('');
  const [followDue, setFollowDue] = useState(addDays(today, 1));
  const [file, setFile] = useState<File>();
  const [checked, setChecked] = useState(false);

  const occurredAt = wholeInput.test(when) ? zonedInputToIso(when, zone) : '';
  const durationMinutes = length.trim() === '' ? null : Number(length);
  const interaction = kind === 'CALL' || kind === 'MEETING';
  const fields = {
    title,
    body,
    ...(interaction
      ? {
          occurredAt,
          outcome,
          durationMinutes,
          ...(kind === 'CALL' ? { direction } : {}),
        }
      : {}),
  };
  const updated =
    kind !== 'FILE' && activity
      ? activityUpdateSchema.safeParse({
          kind,
          revision: activity.revision,
          ...fields,
        })
      : null;
  const created =
    kind !== 'FILE' && !activity
      ? activityInputSchema.safeParse({
          kind,
          record,
          ...fields,
          ...(interaction && following
            ? { followUp: { title: followTitle, dueDate: followDue } }
            : {}),
        })
      : null;
  const parsed = updated ?? created;
  const fileProblem = !file
    ? 'Choose a file to upload.'
    : !file.size || file.size > MAX_ATTACHMENT_BYTES
      ? 'Choose a file between 1 byte and 1 MB.'
      : undefined;
  const issues =
    kind === 'FILE'
      ? [
          ...(record ? [] : [{ path: 'record', message: 'Choose a record.' }]),
          ...(fileProblem ? [{ path: 'file', message: fileProblem }] : []),
        ]
      : parsed && !parsed.success
        ? parsed.error.issues.map(({ path, message }) => ({
            path: path.join('.'),
            message,
          }))
        : [];
  const problem = (path: string) =>
    checked ? issues.find((issue) => issue.path === path)?.message : undefined;

  const save = useMutation({
    mutationFn: async () => {
      if (kind === 'FILE') {
        const content = await readBase64File(file!);
        return uploadActivity(context, {
          record: record!,
          name: file!.name,
          content,
        });
      }
      if (activity && updated?.success)
        return updateActivity(context, activity.id, updated.data);
      if (created?.success) return createActivity(context, created.data);
      throw new Error('Check the highlighted fields.');
    },
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  const started = Boolean(
    title.trim() || body.trim() || file || (record && !known),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    setChecked(true);
    if (issues.length) {
      const wrong = issues.map(({ path }) => path);
      const first = order.find((path) => wrong.includes(path));
      document.getElementById(`log-${first?.replace('.', '-')}`)?.focus();
      return;
    }
    save.mutate(undefined, {
      onSuccess: ({ activity: saved }) => {
        toast.success(
          activity
            ? 'Changes saved'
            : kind === 'FILE'
              ? 'File uploaded'
              : kind === 'NOTE'
                ? 'Note added'
                : `${ACTIVITY_LABELS[kind]} logged${following ? ' with a follow-up task' : ''}`,
          { description: saved.title },
        );
        close();
        void refreshCrm(client, context);
      },
    });
  }

  const outcomes = kind === 'MEETING' ? MEETING_OUTCOMES : CALL_OUTCOMES;
  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && close()}>
      <SheetContent
        side="right"
        closeLabel="Close"
        className="log-drawer"
        onOpenAutoFocus={(event) => {
          const first = (
            event.currentTarget as HTMLElement
          ).querySelector<HTMLElement>(
            '.log-fields :is(input, textarea, button, [tabindex]):not([disabled]):not([tabindex="-1"])',
          );
          if (!first) return;
          event.preventDefault();
          first.focus();
        }}
        onInteractOutside={(event) => {
          if (started) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (
            document.getElementById(returnFocus) ??
            document.querySelector<HTMLElement>('#main h1')
          )?.focus();
        }}
      >
        <header className="ui-sheet-header">
          <DialogTitle>
            {activity
              ? `Edit ${ACTIVITY_LABELS[activity.kind].toLowerCase()}`
              : 'Log activity'}
          </DialogTitle>
          <DialogDescription>
            {known && 'name' in known
              ? `${recordKinds[known.kind].title}: ${known.name}`
              : 'Saved to the record’s timeline and the Activity page.'}
          </DialogDescription>
          {!activity && (
            <Segmented
              label="Type"
              className="log-kinds"
              value={kind}
              options={kinds.map((value) => ({
                value,
                label: ACTIVITY_LABELS[value],
              }))}
              onValueChange={(next) => {
                setKind(next);
                if (next === 'CALL' || next === 'MEETING')
                  setOutcome(firstOutcome[next]);
              }}
            />
          )}
        </header>
        <form className="ui-sheet-form" noValidate onSubmit={submit}>
          <div className="ui-sheet-body log-fields">
            {!known && (
              <RecordPicker
                context={context}
                id="log-record"
                error={problem('record') && 'Choose the record this is about.'}
                onChange={setRecord}
              />
            )}
            {interaction && (
              <>
                <div className="log-group">
                  <span className="ui-label" aria-hidden="true">
                    Outcome
                  </span>
                  <Segmented
                    label="Outcome"
                    className="log-outcomes"
                    value={outcome}
                    options={outcomes.map((value) => ({
                      value,
                      label: ACTIVITY_OUTCOME_LABELS[value],
                    }))}
                    onValueChange={setOutcome}
                  />
                </div>
                {kind === 'CALL' && (
                  <div className="log-group">
                    <span className="ui-label" aria-hidden="true">
                      Direction
                    </span>
                    <Segmented
                      label="Direction"
                      value={direction}
                      options={callDirectionSchema.options.map((value) => ({
                        value,
                        label: CALL_DIRECTION_LABELS[value],
                      }))}
                      onValueChange={setDirection}
                    />
                  </div>
                )}
                <div className="log-when">
                  <DateField
                    id="log-occurredAt"
                    label="When"
                    time
                    value={when}
                    error={
                      problem('occurredAt') &&
                      (occurredAt
                        ? problem('occurredAt')
                        : 'Choose when it happened.')
                    }
                    onChange={(event) => setWhen(event.target.value)}
                  />
                  <TextField
                    id="log-durationMinutes"
                    label="Minutes"
                    optional
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_ACTIVITY_MINUTES}
                    value={length}
                    error={
                      problem('durationMinutes') &&
                      `Enter whole minutes, up to ${format.number(MAX_ACTIVITY_MINUTES)}.`
                    }
                    onChange={(event) => setLength(event.target.value)}
                  />
                </div>
                <div
                  className="log-quick"
                  role="group"
                  aria-label="Quick times"
                >
                  {(
                    [
                      ['Now', 0],
                      ['15 min ago', 15],
                      ['1 hour ago', 60],
                      ['Yesterday', 24 * 60],
                    ] as const
                  ).map(([label, minutes]) => (
                    <Button
                      key={label}
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setWhen(isoToZonedInput(minutesAgo(minutes), zone))
                      }
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </>
            )}
            {kind !== 'FILE' && (
              <TextField
                id="log-title"
                label={interaction ? 'Summary' : 'Title'}
                placeholder={
                  kind === 'NOTE'
                    ? 'For example, Discovery recap'
                    : kind === 'CALL'
                      ? 'For example, Pricing walkthrough'
                      : 'For example, Quarterly review'
                }
                maxLength={140}
                value={title}
                error={problem('title')}
                onChange={(event) => setTitle(event.target.value)}
              />
            )}
            {kind === 'NOTE' && (
              <TextareaField
                id="log-body"
                label="Note"
                rows={9}
                maxLength={8000}
                placeholder="Plain text, up to 8,000 characters"
                value={body}
                error={problem('body')}
                onChange={(event) => setBody(event.target.value)}
              />
            )}
            {interaction && (
              <TextareaField
                id="log-body"
                label="Notes"
                optional
                rows={5}
                maxLength={8000}
                placeholder={placeholders[kind]}
                value={body}
                error={problem('body')}
                onChange={(event) => setBody(event.target.value)}
              />
            )}
            {interaction && !activity && (
              <fieldset className="log-follow-up">
                <legend className="activity-hidden">Follow-up</legend>
                <CheckboxField
                  label="Add a follow-up task"
                  checked={following}
                  onCheckedChange={(value) => setFollowing(value === true)}
                />
                {following && (
                  <>
                    <div className="log-when">
                      <TextField
                        id="log-followUp-title"
                        label="Task"
                        placeholder="For example, Send revised pricing"
                        maxLength={140}
                        value={followTitle}
                        error={problem('followUp.title')}
                        onChange={(event) => setFollowTitle(event.target.value)}
                      />
                      <DateField
                        id="log-followUp-dueDate"
                        label="Due"
                        value={followDue}
                        error={
                          problem('followUp.dueDate') && 'Choose a due date.'
                        }
                        onChange={(event) => setFollowDue(event.target.value)}
                      />
                    </div>
                    <div
                      className="log-quick"
                      role="group"
                      aria-label="Quick due dates"
                    >
                      {(
                        [
                          ['Tomorrow', 1],
                          ['In 3 days', 3],
                          ['Next week', 7],
                        ] as const
                      ).map(([label, days]) => (
                        <Button
                          key={label}
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setFollowDue(addDays(today, days))}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                    <p className="log-hint">
                      Assigned to you, on the same record.
                    </p>
                  </>
                )}
              </fieldset>
            )}
            {kind === 'FILE' && (
              <Field
                id="log-file"
                label="File"
                hint="PDF, PNG, JPEG or plain text, up to 1 MB."
                error={problem('file')}
              >
                <Input
                  type="file"
                  accept={ATTACHMENT_ACCEPT}
                  disabled={save.isPending}
                  onChange={(event) => setFile(event.target.files?.[0])}
                />
              </Field>
            )}
          </div>
          <footer className="ui-sheet-footer">
            <AuthFeedback error={save.error} />
            <Button type="submit" disabled={save.isPending}>
              {save.isPending
                ? 'Saving…'
                : activity
                  ? 'Save changes'
                  : submitLabels[kind]}
            </Button>
            <DialogClose asChild>
              <Button variant="secondary" disabled={save.isPending}>
                Cancel
              </Button>
            </DialogClose>
          </footer>
        </form>
      </SheetContent>
    </Dialog>
  );
}

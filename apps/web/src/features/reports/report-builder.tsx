import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  REPORT_DAY_OPTIONS,
  REPORT_LABELS,
  REPORT_SCHEDULES,
  reportInputSchema,
  type AiReportDraft,
  type ReportFilter,
  type ReportInput,
  type SavedReport,
} from '@crm/contracts';
import { Button, Input, Label, StatusMessage, toast } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthField } from '../auth/auth-field';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { reportPreviewOptions, saveReport } from './reports-api';
import { ReportTable } from './report-result';

const schedules = { NONE: 'Off', DAILY: 'Daily', WEEKLY: 'Weekly' };
export function ReportBuilder({
  context,
  saved,
  draft,
  kinds,
  close,
  onSave,
}: {
  context: CollaborationContext;
  saved: SavedReport | null;
  draft?: AiReportDraft | undefined;
  kinds: ReportFilter['kind'][];
  close: () => void;
  onSave: (report: SavedReport) => void;
}) {
  const [input, setInput] = useState<ReportInput>(() =>
    saved
      ? {
          name: saved.name,
          kind: saved.kind,
          days: saved.days,
          pinned: saved.pinned,
          schedule: saved.schedule,
        }
      : {
          name: draft?.name ?? '',
          kind: draft?.result.kind ?? kinds[0]!,
          days: draft?.result.days ?? 30,
          pinned: false,
          schedule: 'NONE',
        },
  );
  const [filter, setFilter] = useState<ReportFilter | null>(null);
  const [validation, setValidation] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (draft) headingRef.current?.focus();
  }, [draft]);
  const preview = useQuery({
    ...reportPreviewOptions(context, filter ?? input),
    enabled: filter !== null,
  });
  const matchesInput = (value: ReportFilter) =>
    value.kind === input.kind && value.days === input.days;
  const showPreview = filter && (!draft || matchesInput(filter));
  const initialPreview =
    !showPreview && draft && matchesInput(draft.result) ? draft.result : null;
  const canManage = context.access.permissions.includes('reports.manage');
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (data: ReportInput) =>
      saveReport(context, data, saved ?? undefined),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async ({ report }) => {
      await refreshCrm(client, context);
      toast.success('Report saved');
      onSave(report);
    },
  });
  return (
    <section className="report-panel" aria-labelledby="report-builder-title">
      <h2 id="report-builder-title" ref={headingRef} tabIndex={-1}>
        {saved
          ? 'Edit report'
          : draft
            ? 'Review generated report'
            : 'Build report'}
      </h2>
      <form
        className="report-form"
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = reportInputSchema.safeParse(input);
          if (!parsed.success) {
            setValidation(
              parsed.error.issues[0]?.message ?? 'Check report settings.',
            );
            return;
          }
          setValidation('');
          save.mutate(parsed.data);
        }}
      >
        {canManage && (
          <AuthField
            id="report-name"
            label="Report name"
            required
            value={input.name}
            maxLength={120}
            onChange={(event) =>
              setInput({ ...input, name: event.currentTarget.value })
            }
          />
        )}
        <div className="report-grid">
          <div className="report-field">
            <Label htmlFor="report-kind">Dataset</Label>
            <select
              id="report-kind"
              className="ui-input"
              value={input.kind}
              onChange={(event) =>
                setInput({
                  ...input,
                  kind: event.currentTarget.value as ReportInput['kind'],
                })
              }
            >
              {kinds.map((kind) => (
                <option value={kind} key={kind}>
                  {REPORT_LABELS[kind]}
                </option>
              ))}
            </select>
          </div>
          <div className="report-field">
            <Label htmlFor="report-days">Date range</Label>
            <select
              id="report-days"
              className="ui-input"
              value={input.days}
              onChange={(event) =>
                setInput({
                  ...input,
                  days: Number(
                    event.currentTarget.value,
                  ) as ReportInput['days'],
                })
              }
            >
              {REPORT_DAY_OPTIONS.map((days) => (
                <option key={days} value={days}>
                  Last {days} days
                </option>
              ))}
            </select>
          </div>
          {canManage && (
            <div className="report-field">
              <Label htmlFor="report-schedule">Scheduled snapshot</Label>
              <select
                id="report-schedule"
                className="ui-input"
                value={input.schedule}
                onChange={(event) =>
                  setInput({
                    ...input,
                    schedule: event.currentTarget
                      .value as ReportInput['schedule'],
                  })
                }
              >
                {REPORT_SCHEDULES.map((schedule) => (
                  <option key={schedule} value={schedule}>
                    {schedules[schedule]}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        {canManage && (
          <label className="report-check">
            <Input
              type="checkbox"
              checked={input.pinned}
              onChange={(event) =>
                setInput({ ...input, pinned: event.currentTarget.checked })
              }
            />
            Pin to workspace dashboard
          </label>
        )}
        <div className="report-actions">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const next = { kind: input.kind, days: input.days };
              if (filter?.kind === next.kind && filter.days === next.days)
                void preview.refetch();
              else setFilter(next);
            }}
            disabled={preview.isFetching}
          >
            Preview report
          </Button>
          {canManage && (
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save report'}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            onClick={close}
            disabled={save.isPending}
          >
            Close builder
          </Button>
        </div>
        {validation && (
          <StatusMessage tone="error" title="Check the report">
            {validation}
          </StatusMessage>
        )}
        <AuthFeedback error={save.error} />
      </form>
      {showPreview && preview.isPending && <p role="status">Running report…</p>}
      {showPreview && preview.isError && (
        <StatusMessage tone="error" title="Unable to preview report">
          {preview.error.message}
        </StatusMessage>
      )}
      {showPreview && preview.isSuccess && (
        <ReportTable result={preview.data} />
      )}
      {initialPreview && <ReportTable result={initialPreview} />}
    </section>
  );
}

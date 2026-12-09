import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  REPORT_KINDS,
  REPORT_LABELS,
  canReadReport,
  type AiReportDraft,
  type SavedReport,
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
import { AiReportForm } from './ai-report-form';
import { ReportBuilder } from './report-builder';
import { DashboardReport, ReportTable } from './report-result';
import {
  aiReportAccessOptions,
  deleteReport,
  downloadReport,
  reportOptions,
  reportsOptions,
  snapshotOptions,
} from './reports-api';
import './reports.css';

type ReportEditor =
  | { mode: 'request' }
  | { mode: 'new'; draft?: AiReportDraft }
  | { mode: 'edit'; saved: SavedReport };

export function ReportsPage() {
  return (
    <CollaborationAccess permission="reports.read">
      {(context) => <Reports context={context} />}
    </CollaborationAccess>
  );
}
function Reports({ context }: { context: CollaborationContext }) {
  const list = useQuery(reportsOptions(context));
  const generation = useQuery(aiReportAccessOptions(context));
  const [selected, setSelected] = useState<string | null>(null);
  const [builder, setBuilder] = useState<ReportEditor | null>(null);
  const kinds = REPORT_KINDS.filter((kind) =>
    canReadReport(context.access.permissions, kind),
  );
  const canManage = context.access.permissions.includes('reports.manage');
  const active = list.data?.reports.find((report) => report.id === selected);
  const pinned = list.data?.reports.filter((report) => report.pinned) ?? [];
  return (
    <div className="collaboration-page report-page">
      <PageHeader
        title="Reports"
        description="Explore workspace data, save reports, and pin the results you use most."
        actions={
          kinds.length > 0 &&
          !builder && (
            <>
              {generation.data?.available && (
                <Button
                  variant="secondary"
                  onClick={() => setBuilder({ mode: 'request' })}
                >
                  Generate with AI
                </Button>
              )}
              <Button onClick={() => setBuilder({ mode: 'new' })}>
                Build report
              </Button>
            </>
          )
        }
      />
      {builder?.mode === 'request' && (
        <AiReportForm
          context={context}
          close={() => setBuilder(null)}
          onGenerated={(draft) => setBuilder({ mode: 'new', draft })}
        />
      )}
      {builder && builder.mode !== 'request' && (
        <ReportBuilder
          key={builder.mode === 'edit' ? builder.saved.id : 'new'}
          context={context}
          saved={builder.mode === 'edit' ? builder.saved : null}
          draft={builder.mode === 'new' ? builder.draft : undefined}
          kinds={kinds}
          close={() => setBuilder(null)}
          onSave={(report) => {
            setBuilder(null);
            setSelected(report.id);
          }}
        />
      )}
      {list.isPending && <PageSkeleton />}
      {list.isError && (
        <StatusMessage
          title="Unable to load reports"
          tone="error"
          action={
            <Button onClick={() => void list.refetch()}>Try again</Button>
          }
        >
          {list.error.message}
        </StatusMessage>
      )}
      {list.isSuccess && (
        <>
          {pinned.length > 0 && (
            <section
              className="report-section"
              aria-labelledby="report-dashboard"
            >
              <h2 id="report-dashboard">Workspace dashboard</h2>
              <div className="report-dashboard-grid">
                {pinned.map((report) => (
                  <DashboardReport
                    key={report.id}
                    context={context}
                    report={report}
                    open={() => setSelected(report.id)}
                  />
                ))}
              </div>
            </section>
          )}
          <section
            className="report-section"
            aria-labelledby="saved-reports-title"
          >
            <h2 id="saved-reports-title">Saved reports</h2>
            {list.data.reports.length === 0 ? (
              <p>No saved reports yet.</p>
            ) : (
              <ul className="report-list">
                {list.data.reports.map((report) => (
                  <li className="report-panel report-between" key={report.id}>
                    <div>
                      <h3>{report.name}</h3>
                      <p className="report-note">
                        {REPORT_LABELS[report.kind]} · Last {report.days} days
                        {report.pinned && ' · Pinned'}
                      </p>
                    </div>
                    <div className="report-actions">
                      <Button
                        variant="secondary"
                        onClick={() => setSelected(report.id)}
                      >
                        View report
                      </Button>
                      {canManage && (
                        <Button
                          variant="secondary"
                          onClick={() =>
                            setBuilder({ mode: 'edit', saved: report })
                          }
                        >
                          Edit report
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {active && (
            <SavedReportView
              key={active.id}
              context={context}
              report={active}
              close={() => setSelected(null)}
            />
          )}
        </>
      )}
    </div>
  );
}

function SavedReportView({
  context,
  report,
  close,
}: {
  context: CollaborationContext;
  report: SavedReport;
  close: () => void;
}) {
  const [snapshot, setSnapshot] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const live = useQuery({
    ...reportOptions(context, report.id),
    enabled: !snapshot,
  });
  const saved = useQuery({
    ...snapshotOptions(context, report.id),
    enabled: snapshot,
  });
  const download = useMutation({
    mutationFn: () => downloadReport(context, report.id, snapshot),
  });
  const client = useQueryClient();
  const format = useRegionalFormat();
  const remove = useMutation({
    mutationFn: () => deleteReport(context, report),
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: async () => {
      await refreshCrm(client, context);
      close();
      toast.success('Report deleted');
    },
  });
  const result = snapshot ? saved.data?.snapshot : live.data;
  const query = snapshot ? saved : live;
  return (
    <section
      className="report-section report-panel"
      aria-label={report.name + ' result'}
    >
      <div className="report-between">
        <h2>{report.name}</h2>
        <div className="report-actions">
          <Button
            variant="secondary"
            disabled={!result || download.isPending}
            onClick={() =>
              download.mutate(undefined, {
                onSuccess: (file) => saveFile(file, 'crm-report.csv'),
              })
            }
          >
            Download CSV
          </Button>
          <Button variant="secondary" onClick={close}>
            Close report
          </Button>
        </div>
      </div>
      {report.schedule !== 'NONE' && (
        <p className="report-note">
          {report.nextRunAt
            ? `Next scheduled snapshot ${format.date(report.nextRunAt)}`
            : 'Schedule paused. Review access and save the report to resume it.'}
        </p>
      )}
      <div className="report-actions">
        <Button
          variant={snapshot ? 'secondary' : 'default'}
          aria-pressed={!snapshot}
          onClick={() => setSnapshot(false)}
        >
          Live data
        </Button>
        <Button
          variant={snapshot ? 'default' : 'secondary'}
          aria-pressed={snapshot}
          onClick={() => setSnapshot(true)}
        >
          Latest snapshot
        </Button>
      </div>
      {query.isPending && <p role="status">Loading report…</p>}
      {query.isError && (
        <StatusMessage
          tone="error"
          title="Unable to load report"
          action={
            <Button onClick={() => void query.refetch()}>Try again</Button>
          }
        >
          {query.error.message}
        </StatusMessage>
      )}
      {snapshot && query.isSuccess && !result && (
        <p>No scheduled snapshot yet.</p>
      )}
      {result && !query.isError && (
        <>
          {snapshot && (
            <p className="report-note">
              Generated {format.date(result.generatedAt)}
            </p>
          )}
          <ReportTable result={result} />
        </>
      )}
      <AuthFeedback error={download.error} />
      {context.access.permissions.includes('reports.manage') && (
        <Button
          id="delete-saved-report"
          variant="destructive"
          onClick={() => setConfirm(true)}
        >
          Delete report
        </Button>
      )}
      {confirm && (
        <CrmDialog
          title="Delete report"
          description={`Delete ${report.name} and its latest snapshot?`}
          close={() => setConfirm(false)}
          pending={remove.isPending}
          returnFocus="delete-saved-report"
        >
          <AuthFeedback error={remove.error} />
          <div className="report-actions">
            <Button
              variant="secondary"
              onClick={() => setConfirm(false)}
              disabled={remove.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
            >
              Delete saved report
            </Button>
          </div>
        </CrmDialog>
      )}
    </section>
  );
}

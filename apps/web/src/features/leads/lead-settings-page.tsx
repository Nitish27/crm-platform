import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import {
  LEAD_RESPONSE_TARGETS,
  MAX_DISQUALIFY_REASONS,
  MAX_LEAD_SOURCES,
  leadSettingsUpdateSchema,
  type LeadSettings,
  type LeadSettingsUpdate,
} from '@crm/contracts';
import {
  Badge,
  Button,
  SelectField,
  StatusMessage,
  TextField,
  toast,
} from '@crm/ui';
import { PageHeader } from '../../app/components/page-header';
import { PageSkeleton } from '../../app/components/page-skeleton';
import { AuthApiError } from '../auth/api';
import {
  CollaborationAccess,
  type CollaborationContext,
} from '../collaboration/collaboration-access';
import { refreshCrm } from '../crm/queries';
import { SettingsLayout } from '../settings/settings-layout';
import { currentAccount } from '../settings/queries';
import { leadSettingsOptions, saveLeadSettings } from './leads-api';
import './leads.css';

const TARGET_LABELS: Record<(typeof LEAD_RESPONSE_TARGETS)[number], string> = {
  15: '15 minutes',
  30: '30 minutes',
  60: '1 hour',
  120: '2 hours',
  240: '4 hours',
  1440: '1 day',
  2880: '2 days',
};
const REOPEN_CHOICES = [30, 60, 90, 180];

type Source = { key: string; id?: string; name: string; archived: boolean };
type Reason = Source & { suggestReopenDays: number | null };
type Draft = {
  /** The version this draft was loaded from; saved with it, never refreshed. */
  revision: number;
  responseTargetMinutes: number;
  sources: Source[];
  reasons: Reason[];
};

const toDraft = (settings: LeadSettings): Draft => ({
  revision: settings.revision,
  responseTargetMinutes: settings.responseTargetMinutes,
  sources: settings.sources.map((source) => ({ key: source.id, ...source })),
  reasons: settings.reasons.map((reason) => ({ key: reason.id, ...reason })),
});
const toInput = (draft: Draft) =>
  leadSettingsUpdateSchema.safeParse({
    revision: draft.revision,
    responseTargetMinutes: draft.responseTargetMinutes,
    sources: draft.sources.map(({ id, name, archived }) => ({
      ...(id ? { id } : {}),
      name,
      archived,
    })),
    reasons: draft.reasons.map(({ id, name, suggestReopenDays, archived }) => ({
      ...(id ? { id } : {}),
      name,
      suggestReopenDays,
      archived,
    })),
  });

const scopeKey = (context: CollaborationContext) =>
  `${context.userId}:${context.organizationId}:${[...context.access.permissions].sort().join(',')}`;

export function LeadSettingsPage() {
  return (
    <SettingsLayout>
      <CollaborationAccess permission="leads.read">
        {(context) => (
          <LeadSettingsContent key={scopeKey(context)} context={context} />
        )}
      </CollaborationAccess>
    </SettingsLayout>
  );
}

function LeadSettingsContent({ context }: { context: CollaborationContext }) {
  const settings = useQuery(leadSettingsOptions(context));
  if (settings.isPending) return <PageSkeleton />;
  if (settings.isError && !settings.data)
    return (
      <StatusMessage
        tone="error"
        title="Lead settings unavailable"
        action={
          <Button onClick={() => void settings.refetch()}>Try again</Button>
        }
      >
        {settings.error.message}
      </StatusMessage>
    );
  return (
    <LeadSettingsForm
      context={context}
      settings={settings.data}
      reload={async () => {
        const result = await settings.refetch();
        return result.isSuccess ? result.data : undefined;
      }}
    />
  );
}

function LeadSettingsForm({
  context,
  settings,
  reload,
}: {
  context: CollaborationContext;
  settings: LeadSettings;
  reload: () => Promise<LeadSettings | undefined>;
}) {
  const client = useQueryClient();
  const canEdit = context.access.permissions.includes('leads.configure');
  // Unsaved edits, with the revision they started from. Until someone edits,
  // the form shows the latest settings, values and revision together.
  const [edits, setEdits] = useState<Draft | null>(null);
  const draft = edits ?? toDraft(settings);
  const dirty = edits !== null;
  const [problem, setProblem] = useState<{
    message: string;
    fields: Record<string, string>;
  } | null>(null);
  const edit = (change: (previous: Draft) => Draft) => {
    setEdits((previous) => change(previous ?? toDraft(settings)));
    setProblem(null);
  };
  const action = useMutation({
    mutationFn: (input: LeadSettingsUpdate) => saveLeadSettings(context, input),
    onSuccess: async (data) => {
      if (!currentAccount(context.userId)) return;
      client.setQueryData(leadSettingsOptions(context).queryKey, data);
      setEdits(null);
      toast.success('Lead settings saved');
      await refreshCrm(client, context);
    },
  });
  const conflict =
    action.error instanceof AuthApiError &&
    action.error.code === 'LEAD_SETTINGS_CONFLICT';

  const save = () => {
    const input = toInput(draft);
    if (!input.success) {
      const fields: Record<string, string> = {};
      for (const issue of input.error.issues)
        fields[issue.path.join('.')] ??= issue.message;
      setProblem({
        message: input.error.issues[0]?.message ?? 'Check the lists.',
        fields,
      });
      return;
    }
    action.mutate(input.data);
  };

  return (
    <div className="personal-settings-page lead-settings">
      <PageHeader
        eyebrow="WORKSPACE SETTINGS"
        title="Leads"
        description="How fast new leads should hear from you, where leads come from, and why they are disqualified."
      />
      {!canEdit && (
        <StatusMessage title="Read-only lead settings">
          Your role can view these settings. Ask an owner or administrator to
          make changes.
        </StatusMessage>
      )}
      <section className="settings-section" aria-labelledby="lead-target">
        <h2 id="lead-target">Response target</h2>
        <p>
          A New lead older than this counts as over target on the Leads page. It
          is counted in calendar time, including nights and weekends.
        </p>
        <SelectField
          id="lead-response-target"
          label="Response target"
          value={draft.responseTargetMinutes}
          disabled={!canEdit}
          options={LEAD_RESPONSE_TARGETS.map((minutes) => ({
            value: minutes,
            label: TARGET_LABELS[minutes],
          }))}
          onValueChange={(value) =>
            edit((previous) => ({
              ...previous,
              responseTargetMinutes: Number(value),
            }))
          }
        />
      </section>

      <ChoiceList
        id="sources"
        title="Sources"
        description="Where leads come from. Archived sources stay on the leads that have them but are no longer offered."
        noun="Source"
        items={draft.sources}
        max={MAX_LEAD_SOURCES}
        canEdit={canEdit}
        errors={problem?.fields ?? {}}
        onChange={(sources) => edit((previous) => ({ ...previous, sources }))}
        create={(): Source => ({
          key: crypto.randomUUID(),
          name: '',
          archived: false,
        })}
      />
      <ChoiceList
        id="reasons"
        title="Disqualify reasons"
        description="Why a lead was disqualified. A suggested reopening date fills in when someone picks the reason."
        noun="Reason"
        items={draft.reasons}
        max={MAX_DISQUALIFY_REASONS}
        canEdit={canEdit}
        errors={problem?.fields ?? {}}
        onChange={(reasons) => edit((previous) => ({ ...previous, reasons }))}
        create={(): Reason => ({
          key: crypto.randomUUID(),
          name: '',
          suggestReopenDays: null,
          archived: false,
        })}
        detail={(reason, index, change) => (
          <SelectField
            id={`reasons-${reason.key}-reopen`}
            label="Suggest reopening after"
            value={reason.suggestReopenDays ?? ''}
            disabled={!canEdit}
            options={[
              { value: '', label: 'None' },
              ...[
                ...new Set([
                  ...REOPEN_CHOICES,
                  ...(reason.suggestReopenDays === null
                    ? []
                    : [reason.suggestReopenDays]),
                ]),
              ]
                .sort((a, b) => a - b)
                .map((days) => ({ value: days, label: `${days} days` })),
            ]}
            onValueChange={(value) =>
              change(index, {
                ...reason,
                suggestReopenDays: value ? Number(value) : null,
              })
            }
          />
        )}
      />

      {problem && !action.error && (
        <StatusMessage tone="error" title="Check these settings">
          {problem.message}
        </StatusMessage>
      )}
      {action.error && (
        <StatusMessage
          tone="error"
          title={
            conflict
              ? 'These settings changed in another session'
              : 'Unable to save lead settings'
          }
          action={
            conflict ? (
              <Button
                variant="secondary"
                onClick={() => {
                  void reload().then((data) => {
                    if (!data) return;
                    setEdits(null);
                    action.reset();
                  });
                }}
              >
                Reload
              </Button>
            ) : undefined
          }
        >
          {action.error.message}
        </StatusMessage>
      )}
      {canEdit && (
        <Button
          className="lead-settings-save"
          disabled={!dirty || action.isPending}
          onClick={save}
        >
          {action.isPending ? 'Saving lead settings…' : 'Save lead settings'}
        </Button>
      )}
    </div>
  );
}

function ChoiceList<T extends Source>({
  id,
  title,
  description,
  noun,
  items,
  max,
  canEdit,
  errors,
  onChange,
  create,
  detail,
}: {
  id: 'sources' | 'reasons';
  title: string;
  description: string;
  noun: string;
  items: T[];
  max: number;
  canEdit: boolean;
  errors: Record<string, string>;
  onChange: (items: T[]) => void;
  create: () => T;
  detail?: (
    item: T,
    index: number,
    change: (index: number, item: T) => void,
  ) => ReactNode;
}) {
  const change = (index: number, item: T) =>
    onChange(items.map((current, at) => (at === index ? item : current)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    if (item) next.splice(index + by, 0, item);
    onChange(next);
  };
  return (
    <section className="settings-section" aria-labelledby={`lead-${id}`}>
      <h2 id={`lead-${id}`}>{title}</h2>
      <p>{description}</p>
      {errors[id] && (
        <p className="lead-settings-error" role="alert">
          {errors[id]}
        </p>
      )}
      <ol className="lead-choice-list">
        {items.map((item, index) => {
          const label =
            item.name.trim() || `${noun.toLowerCase()} ${index + 1}`;
          return (
            <li key={item.key} data-archived={item.archived || undefined}>
              {canEdit ? (
                <TextField
                  id={`${id}-${item.key}-name`}
                  label={`${noun} ${index + 1} name`}
                  value={item.name}
                  maxLength={100}
                  error={errors[`${id}.${index}.name`]}
                  onChange={(event) =>
                    change(index, { ...item, name: event.target.value })
                  }
                />
              ) : (
                <span className="lead-choice-name">{item.name}</span>
              )}
              {item.archived && <Badge>Archived</Badge>}
              {detail?.(item, index, change)}
              {canEdit && (
                <div className="lead-choice-actions">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Move ${label} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp size={16} aria-hidden="true" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Move ${label} down`}
                    disabled={index === items.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown size={16} aria-hidden="true" />
                  </Button>
                  {item.id ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`${item.archived ? 'Restore' : 'Archive'} ${label}`}
                      onClick={() =>
                        change(index, { ...item, archived: !item.archived })
                      }
                    >
                      {item.archived ? 'Restore' : 'Archive'}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`Remove ${label}`}
                      onClick={() =>
                        onChange(items.filter((_, at) => at !== index))
                      }
                    >
                      Remove
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {canEdit && (
        <Button
          variant="secondary"
          disabled={items.length >= max}
          onClick={() => onChange([...items, create()])}
        >
          <Plus size={16} aria-hidden="true" /> Add {noun.toLowerCase()}
        </Button>
      )}
    </section>
  );
}

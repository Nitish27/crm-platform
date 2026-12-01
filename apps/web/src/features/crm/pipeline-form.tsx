import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button, DialogClose, Input, Label } from '@crm/ui';
import {
  DEAL_STAGE_LABELS,
  dealStageKindSchema,
  MAX_PIPELINE_STAGES,
  pipelineInputSchema,
  pipelineUpdateSchema,
  STARTER_PIPELINE,
  type PipelineInput,
  type PipelineUpdate,
  type PipelineView,
} from '@crm/contracts';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { AuthFeedback } from '../auth/auth-feedback';
import { CrmDialog } from './crm-dialog';
import { addPipeline, editPipeline } from './deals-api';
import { refreshAfterConflict, refreshCrm } from './queries';

type StageDraft = {
  key: string;
  id?: string;
  name: string;
  kind: keyof typeof DEAL_STAGE_LABELS;
  probability: number | null;
};

export function PipelineForm({
  context,
  pipeline,
  close,
}: {
  context: CollaborationContext;
  pipeline?: PipelineView;
  close: () => void;
}) {
  const client = useQueryClient();
  const [revision] = useState(pipeline?.revision);
  const [name, setName] = useState(pipeline?.name ?? '');
  const [stages, setStages] = useState<StageDraft[]>(
    () =>
      pipeline?.stages.map(({ id, name, kind, probability }) => ({
        key: id,
        id,
        name,
        kind,
        probability,
      })) ??
      STARTER_PIPELINE.stages.map((stage) => ({
        ...stage,
        key: crypto.randomUUID(),
      })),
  );
  const [validation, setValidation] = useState('');
  const action = useMutation({
    mutationFn: (input: PipelineInput | PipelineUpdate) =>
      pipeline && 'revision' in input
        ? editPipeline(context, pipeline.id, input)
        : addPipeline(context, input),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  const change = (index: number, patch: Partial<StageDraft>) =>
    setStages((previous) =>
      previous.map((stage, position) =>
        position === index ? { ...stage, ...patch } : stage,
      ),
    );
  const reorder = (from: number, offset: number) =>
    setStages((previous) => {
      const to = from + offset;
      if (to < 0 || to >= previous.length) return previous;
      const next = [...previous];
      [next[from], next[to]] = [previous[to]!, previous[from]!];
      return next;
    });
  const title = pipeline ? 'Edit pipeline' : 'Add pipeline';
  return (
    <CrmDialog
      title={title}
      description="Arrange the stages in the order deals should appear. Include an open, won, and lost stage."
      close={close}
      pending={action.isPending}
      returnFocus={pipeline ? 'pipeline-edit-' + pipeline.id : 'pipeline-add'}
    >
      <form
        className="auth-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            name,
            stages: stages.map(({ id, name, kind, probability }) => ({
              ...(id ? { id } : {}),
              name,
              kind,
              probability,
            })),
          };
          const result =
            revision === undefined
              ? pipelineInputSchema.safeParse(input)
              : pipelineUpdateSchema.safeParse({ ...input, revision });
          if (!result.success) {
            setValidation(
              result.error.issues[0]?.message ?? 'Check the pipeline fields.',
            );
            return;
          }
          setValidation('');
          action.mutate(result.data, { onSuccess: close });
        }}
      >
        <div className="crm-filter-field">
          <Label htmlFor="pipeline-name">Pipeline name</Label>
          <Input
            id="pipeline-name"
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <ol className="pipeline-draft">
          {stages.map((stage, index) => (
            <li key={stage.key} className="pipeline-stage-editor">
              <div className="crm-filter-field">
                <Label htmlFor={`stage-name-${stage.key}`}>
                  Stage {index + 1} name
                </Label>
                <Input
                  id={`stage-name-${stage.key}`}
                  value={stage.name}
                  maxLength={80}
                  onChange={(event) =>
                    change(index, { name: event.target.value })
                  }
                />
              </div>
              <div className="deal-form-row">
                <div className="crm-filter-field">
                  <Label htmlFor={`stage-kind-${stage.key}`}>Outcome</Label>
                  <select
                    id={`stage-kind-${stage.key}`}
                    className="workspace-select"
                    value={stage.kind}
                    onChange={(event) => {
                      const next = dealStageKindSchema.parse(
                        event.target.value,
                      );
                      change(index, {
                        kind: next,
                        probability:
                          next === 'WON'
                            ? 100
                            : next === 'LOST'
                              ? 0
                              : stage.probability,
                      });
                    }}
                  >
                    {dealStageKindSchema.options.map((kind) => (
                      <option key={kind} value={kind}>
                        {DEAL_STAGE_LABELS[kind]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="crm-filter-field">
                  <Label htmlFor={`stage-probability-${stage.key}`}>
                    Probability (%)
                  </Label>
                  <Input
                    id={`stage-probability-${stage.key}`}
                    type="number"
                    min={0}
                    max={100}
                    value={stage.probability ?? ''}
                    disabled={stage.kind !== 'OPEN'}
                    onChange={(event) =>
                      change(index, {
                        probability: Number.isFinite(event.target.valueAsNumber)
                          ? event.target.valueAsNumber
                          : null,
                      })
                    }
                  />
                </div>
              </div>
              <div className="pipeline-stage-actions">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Move stage ${index + 1} up`}
                  disabled={index === 0}
                  onClick={() => reorder(index, -1)}
                >
                  <ArrowUp size={16} aria-hidden="true" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Move stage ${index + 1} down`}
                  disabled={index === stages.length - 1}
                  onClick={() => reorder(index, 1)}
                >
                  <ArrowDown size={16} aria-hidden="true" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove stage ${index + 1}`}
                  disabled={stages.length <= 3}
                  onClick={() =>
                    setStages((previous) =>
                      previous.filter((item) => item.key !== stage.key),
                    )
                  }
                >
                  <Trash2 size={16} aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ol>
        <Button
          variant="secondary"
          disabled={stages.length >= MAX_PIPELINE_STAGES}
          onClick={() =>
            setStages((previous) => [
              ...previous,
              {
                key: crypto.randomUUID(),
                name: '',
                kind: 'OPEN',
                probability: 10,
              },
            ])
          }
        >
          <Plus size={16} aria-hidden="true" /> Add stage
        </Button>
        {validation && <p role="alert">{validation}</p>}
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={action.isPending}>
            {action.isPending ? 'Saving…' : 'Save pipeline'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

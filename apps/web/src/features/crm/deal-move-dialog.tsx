import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose, Label, toast } from '@crm/ui';
import type { DealView, PipelineView } from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from './crm-dialog';
import { moveDeal } from './deals-api';
import { refreshAfterConflict, refreshCrm } from './queries';

export function DealMoveDialog({
  context,
  deal,
  pipelines,
  close,
  returnFocus,
}: {
  context: CollaborationContext;
  deal: DealView;
  pipelines: PipelineView[];
  close: () => void;
  returnFocus: string;
}) {
  const [original] = useState(deal);
  const [pipelineId, setPipeline] = useState(original.pipeline.id);
  const [stageId, setStage] = useState(original.stage.id);
  const pipeline = pipelines.find((entry) => entry.id === pipelineId);
  const stageAvailable = pipeline?.stages.some((stage) => stage.id === stageId);
  const unchanged =
    pipelineId === original.pipeline.id && stageId === original.stage.id;
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: () =>
      moveDeal(context, original.id, {
        pipelineId,
        stageId,
        revision: original.revision,
      }),
    onSuccess: () => refreshCrm(client, context),
    onError: (error) => refreshAfterConflict(client, context, error),
  });
  return (
    <CrmDialog
      title="Move deal"
      description={`Choose where to move ${original.name}.`}
      pending={action.isPending}
      close={close}
      returnFocus={returnFocus}
    >
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!stageAvailable || unchanged) return;
          action.mutate(undefined, {
            onSuccess: () => {
              close();
              toast.success('Deal moved');
            },
          });
        }}
      >
        <div className="crm-filter-field">
          <Label htmlFor="deal-move-pipeline">Pipeline</Label>
          <select
            id="deal-move-pipeline"
            className="workspace-select"
            value={pipelineId}
            disabled={action.isPending}
            onChange={(event) => {
              setPipeline(event.target.value);
              setStage('');
            }}
          >
            <option value="" disabled>
              Select a pipeline
            </option>
            {pipelines.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </div>
        <div className="crm-filter-field">
          <Label htmlFor="deal-move-stage">Destination stage</Label>
          <select
            id="deal-move-stage"
            className="workspace-select"
            value={stageAvailable ? stageId : ''}
            onChange={(event) => setStage(event.target.value)}
            disabled={action.isPending || !pipeline}
          >
            <option value="" disabled>
              Select a stage
            </option>
            {pipeline?.stages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.name}
              </option>
            ))}
          </select>
        </div>
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="submit"
            disabled={action.isPending || !stageAvailable || unchanged}
          >
            {action.isPending ? 'Moving…' : 'Move deal'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

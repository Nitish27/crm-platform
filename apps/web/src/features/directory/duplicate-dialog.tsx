import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose, Label } from '@crm/ui';
import type { DirectoryRecord } from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { DirectoryError } from '../collaboration/directory-controls';
import { CrmDialog } from '../crm/crm-dialog';
import { recordPaths } from '../crm/api';
import { refreshAfterConflict, refreshCrm } from '../crm/queries';
import { duplicateOptions, mergeRecords } from './api';
import { DirectoryRecordLink } from './record-link';

export function DuplicateDialog({
  context,
  record,
  close,
}: {
  context: CollaborationContext;
  record: DirectoryRecord;
  close: () => void;
}) {
  const [original] = useState(record);
  const [other, setOther] = useState<DirectoryRecord | null>(null);
  const [keepOriginal, setKeepOriginal] = useState(true);
  const result = useQuery(
    duplicateOptions(context, original.kind, original.id),
  );
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: (candidate: DirectoryRecord) => {
      const first = { id: original.id, revision: original.revision };
      const second = { id: candidate.id, revision: candidate.revision };
      return mergeRecords(context, {
        kind: original.kind,
        keep: keepOriginal ? first : second,
        source: keepOriginal ? second : first,
      });
    },
    onError: (error) => refreshAfterConflict(client, context, error),
    onSuccess: () => refreshCrm(client, context),
  });
  const resource = recordPaths[original.kind];
  const canMerge =
    context.access.permissions.includes('directory.merge') &&
    context.access.permissions.includes(`${resource}.update`) &&
    context.access.permissions.includes(`${resource}.delete`);
  return (
    <CrmDialog
      title="Duplicate matches"
      description={`Review records matching ${original.name}.`}
      close={close}
      pending={action.isPending}
      returnFocus={'directory-duplicates-' + original.id}
    >
      {result.isError ? (
        <DirectoryError
          error={result.error}
          retry={() => void result.refetch()}
        />
      ) : result.isPending ? (
        <p role="status">Checking matches…</p>
      ) : result.data.records.length ? (
        <ul className="directory-duplicates">
          {result.data.records.map((item) => (
            <li key={item.id}>
              <DirectoryRecordLink record={item} />{' '}
              {item.summary && <span>{item.summary}</span>}
              {canMerge && (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-pressed={other?.id === item.id}
                  onClick={() => {
                    setOther(item);
                    setKeepOriginal(true);
                  }}
                >
                  Select match
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>No matching duplicates.</p>
      )}
      {other && (
        <div className="crm-filter-field">
          <Label htmlFor="directory-merge-keep">Record to keep</Label>
          <select
            id="directory-merge-keep"
            className="workspace-select"
            value={keepOriginal ? 'original' : 'other'}
            onChange={(event) =>
              setKeepOriginal(event.target.value === 'original')
            }
          >
            <option value="original">{original.name} (current)</option>
            <option value="other">{other.name} (match)</option>
          </select>
          <p>
            The merge moves linked activity and permanently removes the other
            record. Values on the record you keep take precedence.
          </p>
        </div>
      )}
      <AuthFeedback error={action.error} />
      <div className="dialog-actions">
        <DialogClose asChild>
          <Button variant="secondary" disabled={action.isPending}>
            Close
          </Button>
        </DialogClose>
        {other && (
          <Button
            variant="destructive"
            disabled={action.isPending}
            onClick={() => action.mutate(other, { onSuccess: close })}
          >
            Merge records
          </Button>
        )}
      </div>
    </CrmDialog>
  );
}

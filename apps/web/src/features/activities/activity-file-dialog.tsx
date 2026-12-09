import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose } from '@crm/ui';
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENT_BYTES,
  type ActivityRecord,
} from '@crm/contracts';
import { AuthField } from '../auth/auth-field';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshCrm } from '../crm/queries';
import { uploadActivity } from './api';

function readContent(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error('The selected file could not be read.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string')
        reject(new Error('The selected file could not be read.'));
      else resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    };
    reader.readAsDataURL(file);
  });
}

export function ActivityFileDialog({
  context,
  record,
  close,
}: {
  context: CollaborationContext;
  record: ActivityRecord;
  close: () => void;
}) {
  const client = useQueryClient();
  const [file, setFile] = useState<File>();
  const action = useMutation({
    mutationFn: async (selected: File) => {
      if (!selected.size || selected.size > MAX_ATTACHMENT_BYTES)
        throw new Error('Choose a file between 1 byte and 1 MiB.');
      const content = await readContent(selected);
      return uploadActivity(context, { record, name: selected.name, content });
    },
    onSuccess: () => refreshCrm(client, context),
  });
  return (
    <CrmDialog
      title="Upload file"
      description="PDF, PNG, JPEG, and plain text up to 1 MiB."
      pending={action.isPending}
      returnFocus="activity-add-FILE"
      close={close}
    >
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (file) action.mutate(file, { onSuccess: close });
        }}
      >
        <AuthField
          id="activity-file"
          label="File"
          type="file"
          accept={ATTACHMENT_ACCEPT}
          disabled={action.isPending}
          onChange={(event) => setFile(event.target.files?.[0])}
        />
        <AuthFeedback error={action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={action.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={!file || action.isPending}>
            {action.isPending ? 'Uploading…' : 'Upload file'}
          </Button>
        </div>
      </form>
    </CrmDialog>
  );
}

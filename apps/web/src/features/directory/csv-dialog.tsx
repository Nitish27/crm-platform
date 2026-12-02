import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, DialogClose, Input, Label } from '@crm/ui';
import {
  CSV_HEADERS,
  MAX_CSV_CHARACTERS,
  type DirectoryImportResult,
  type DirectoryKind,
} from '@crm/contracts';
import { saveFile } from '../../app/download';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { CrmDialog } from '../crm/crm-dialog';
import { refreshCrm } from '../crm/queries';
import { importRecords } from './api';

export function CsvImportDialog({
  context,
  kind,
  close,
}: {
  context: CollaborationContext;
  kind: DirectoryKind;
  close: () => void;
}) {
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<DirectoryImportResult | null>(null);
  const [fileError, setFileError] = useState<Error | null>(null);
  const [reading, setReading] = useState(false);
  const [imported, setImported] = useState(false);
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: (inspect: boolean) =>
      importRecords(context, { kind, csv, preview: inspect }),
    onSuccess: async (result, inspect) => {
      setPreview(result);
      if (!inspect && result.imported > 0) {
        setImported(true);
        await refreshCrm(client, context);
      }
    },
  });
  const pending = reading || action.isPending;
  const read = async (file: File | undefined) => {
    if (!file) return;
    setPreview(null);
    setImported(false);
    setFileError(null);
    setCsv('');
    setReading(true);
    try {
      if (file.size > MAX_CSV_CHARACTERS * 4)
        throw new Error('Choose a smaller CSV file.');
      const value = await file.text();
      if (value.length > MAX_CSV_CHARACTERS)
        throw new Error('Use up to 24,000 CSV characters.');
      setCsv(value);
    } catch (error) {
      setFileError(
        error instanceof Error
          ? error
          : new Error('The CSV file could not be read.'),
      );
    } finally {
      setReading(false);
    }
  };
  return (
    <CrmDialog
      title="Import CSV"
      description="Preview validation for up to 100 rows. Correct row errors before importing."
      pending={pending}
      close={close}
      returnFocus="directory-import"
    >
      <div className="auth-form">
        <Button
          variant="secondary"
          onClick={() =>
            saveFile(
              new Blob([CSV_HEADERS[kind].join(',') + '\r\n'], {
                type: 'text/csv',
              }),
              kind + '-template.csv',
            )
          }
        >
          Download template
        </Button>
        <div className="crm-filter-field">
          <Label htmlFor="directory-csv-file">CSV file</Label>
          <Input
            id="directory-csv-file"
            accept=".csv,text/csv"
            type="file"
            disabled={pending}
            onChange={(event) => void read(event.target.files?.[0])}
          />
        </div>
        <div className="crm-filter-field">
          <Label htmlFor="directory-csv-text">CSV content</Label>
          <textarea
            id="directory-csv-text"
            className="ui-input activity-textarea"
            rows={5}
            maxLength={MAX_CSV_CHARACTERS}
            disabled={pending}
            value={csv}
            onChange={(event) => {
              setCsv(event.target.value);
              setPreview(null);
              setImported(false);
              setFileError(null);
            }}
          />
        </div>
        {preview && (
          <div role="status">
            <p>
              {preview.imported
                ? `Imported ${preview.imported} records.`
                : `${preview.rows} rows checked. ${preview.errors.length} errors.`}
            </p>
            {preview.errors.length > 0 && (
              <ul>
                {preview.errors.map(({ row, message }) => (
                  <li key={row}>
                    Row {row} · {message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <AuthFeedback error={fileError ?? action.error} />
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="secondary" disabled={pending}>
              {imported ? 'Done' : 'Cancel'}
            </Button>
          </DialogClose>
          {!imported && (
            <Button
              variant="secondary"
              disabled={pending || !csv.trim()}
              onClick={() => action.mutate(true)}
            >
              Preview CSV
            </Button>
          )}
          {!imported &&
            preview &&
            preview.rows > 0 &&
            preview.errors.length === 0 && (
              <Button disabled={pending} onClick={() => action.mutate(false)}>
                Import records
              </Button>
            )}
        </div>
      </div>
    </CrmDialog>
  );
}

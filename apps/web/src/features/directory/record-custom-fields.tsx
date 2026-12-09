import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@crm/ui';
import type { DirectoryKind } from '@crm/contracts';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { DirectoryError } from '../collaboration/directory-controls';
import { recordPaths } from '../crm/api';
import { fieldsOptions, recordOptions } from './api';
import { formatCustomValue } from './directory-columns';
import { ValuesDialog } from './field-dialogs';

export function RecordCustomFields({
  context,
  kind,
  id,
  locked,
}: {
  context: CollaborationContext;
  kind: DirectoryKind;
  id: string;
  locked: boolean;
}) {
  const definitions = useQuery(fieldsOptions(context, kind));
  const fields =
    definitions.data?.fields.filter((field) => !field.archived) ?? [];
  const result = useQuery({
    ...recordOptions(context, kind, id),
    enabled: fields.length > 0,
  });
  const [editing, setEditing] = useState(false);
  if (definitions.isError)
    return (
      <DirectoryError
        error={definitions.error}
        retry={() => void definitions.refetch()}
      />
    );
  if (!fields.length) return null;
  return (
    <section
      className="crm-record-panel directory-custom"
      aria-labelledby="record-fields-heading"
    >
      <header>
        <h2 id="record-fields-heading">Custom fields</h2>
        {!locked &&
          result.data &&
          context.access.permissions.includes(
            `${recordPaths[kind]}.update`,
          ) && (
            <Button
              id="record-custom-edit"
              size="sm"
              variant="secondary"
              onClick={() => setEditing(true)}
            >
              Edit custom fields
            </Button>
          )}
      </header>
      {result.isPending ? (
        <p role="status">Loading custom fields…</p>
      ) : result.isError ? (
        <DirectoryError
          error={result.error}
          retry={() => void result.refetch()}
        />
      ) : (
        <dl className="crm-fields">
          {fields.map((field) => (
            <div key={field.id}>
              <dt>{field.name}</dt>
              <dd>{formatCustomValue(result.data.record.values[field.id])}</dd>
            </div>
          ))}
        </dl>
      )}
      {editing && result.data && (
        <ValuesDialog
          context={context}
          record={result.data.record}
          fields={fields}
          close={() => setEditing(false)}
          returnFocus="record-custom-edit"
        />
      )}
    </section>
  );
}

import { Button } from '@crm/ui';
import type {
  DirectoryField,
  DirectoryFilters,
  DirectoryRecord,
} from '@crm/contracts';
import { columnLabel, formatCustomValue } from './directory-columns';
import { DirectoryRecordLink } from './record-link';

export function DirectoryTable({
  records,
  fields,
  columns,
  selected,
  selectable,
  toggle,
  togglePage,
  changeValues,
  review,
  displayTime,
}: {
  records: DirectoryRecord[];
  fields: DirectoryField[];
  columns: DirectoryFilters['columns'];
  selected: Map<string, DirectoryRecord>;
  selectable: boolean;
  toggle: (record: DirectoryRecord) => void;
  togglePage: (records: DirectoryRecord[]) => void;
  changeValues: ((record: DirectoryRecord) => void) | undefined;
  review: (record: DirectoryRecord) => void;
  displayTime: (value: string) => string;
}) {
  const visible = columns.filter((column) => columnLabel(column, fields));
  return (
    <div
      className="collaboration-table-scroll"
      role="region"
      aria-label="Directory results"
      tabIndex={0}
    >
      <table className="collaboration-table crm-table directory-table">
        <thead>
          <tr>
            {selectable && (
              <th scope="col">
                <input
                  type="checkbox"
                  aria-label="Select page"
                  checked={records.every((record) => selected.has(record.id))}
                  onChange={() => togglePage(records)}
                />
              </th>
            )}
            <th scope="col">Record</th>
            {visible.map((column) => (
              <th scope="col" key={column}>
                {columnLabel(column, fields)}
              </th>
            ))}
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr key={record.id}>
              {selectable && (
                <td>
                  <input
                    type="checkbox"
                    aria-label={'Select ' + record.name}
                    checked={selected.has(record.id)}
                    onChange={() => toggle(record)}
                  />
                </td>
              )}
              <td>
                <DirectoryRecordLink record={record} />
              </td>
              {visible.map((column) => (
                <td key={column}>
                  {column === 'summary'
                    ? record.summary || '—'
                    : column === 'owner'
                      ? (record.owner?.name ?? '—')
                      : column === 'createdAt'
                        ? displayTime(record.createdAt)
                        : formatCustomValue(record.values[column])}
                </td>
              ))}
              <td>
                <div className="directory-actions">
                  {changeValues && fields.length > 0 && !record.locked && (
                    <Button
                      id={'directory-values-' + record.id}
                      size="sm"
                      variant="secondary"
                      onClick={() => changeValues(record)}
                    >
                      Edit custom fields
                    </Button>
                  )}
                  {!record.locked && (
                    <Button
                      id={'directory-duplicates-' + record.id}
                      size="sm"
                      variant="ghost"
                      onClick={() => review(record)}
                    >
                      Duplicate matches
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

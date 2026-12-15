import {
  Button,
  Checkbox,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@crm/ui';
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
  const someSelected = records.some((record) => selected.has(record.id));
  const allSelected = records.every((record) => selected.has(record.id));
  return (
    <TableContainer label="Directory results">
      <Table className="crm-table directory-table">
        <TableHeader>
          <TableRow>
            {selectable && (
              <TableHead>
                <Checkbox
                  aria-label="Select page"
                  checked={allSelected}
                  indeterminate={someSelected && !allSelected}
                  onChange={() => togglePage(records)}
                />
              </TableHead>
            )}
            <TableHead>Record</TableHead>
            {visible.map((column) => (
              <TableHead key={column}>{columnLabel(column, fields)}</TableHead>
            ))}
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {records.map((record) => (
            <TableRow key={record.id}>
              {selectable && (
                <TableCell>
                  <Checkbox
                    aria-label={'Select ' + record.name}
                    checked={selected.has(record.id)}
                    onChange={() => toggle(record)}
                  />
                </TableCell>
              )}
              <TableCell>
                <DirectoryRecordLink record={record} />
              </TableCell>
              {visible.map((column) => (
                <TableCell key={column}>
                  {column === 'summary'
                    ? record.summary || '—'
                    : column === 'owner'
                      ? (record.owner?.name ?? '—')
                      : column === 'createdAt'
                        ? displayTime(record.createdAt)
                        : formatCustomValue(record.values[column])}
                </TableCell>
              ))}
              <TableCell>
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
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

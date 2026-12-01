import {
  CSV_HEADERS,
  MAX_CSV_IMPORT_ROWS,
  type DirectoryKind,
} from '@crm/contracts';

export function parseCsv(kind: DirectoryKind, input: string): string[][] {
  const csv = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  let closed = false;
  const endValue = () => {
    row.push(value);
    value = '';
    closed = false;
  };
  const endRow = () => {
    endValue();
    if (row.some((cell) => cell.trim() !== '')) rows.push(row);
    row = [];
    if (rows.length > MAX_CSV_IMPORT_ROWS + 1)
      throw new Error('Import up to 100 data rows at a time.');
  };
  for (let index = 0; index < csv.length; index++) {
    const char = csv[index]!;
    if (quoted) {
      if (char !== '"') value += char;
      else if (csv[index + 1] === '"') {
        value += '"';
        index++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === ',') endValue();
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && csv[index + 1] === '\n') index++;
      endRow();
    } else if (char === '"' && !value && !closed) quoted = true;
    else if (closed || char === '"')
      throw new Error('Check quoting and delimiters in the CSV.');
    else value += char;
  }
  if (quoted) throw new Error('Close all quoted CSV fields.');
  if (row.length || value || closed) endRow();
  const headers = rows[0]?.map((cell) => cell.trim()) ?? [];
  const template: readonly string[] = CSV_HEADERS[kind];
  if (
    !headers.length ||
    !headers.every((header) => template.includes(header)) ||
    new Set(headers).size !== headers.length
  )
    throw new Error('Use unique column names from the CSV template.');
  if (rows.length < 2) throw new Error('Include at least one data row.');
  return [headers, ...rows.slice(1)];
}

export function formatCsv(rows: string[][]) {
  return (
    rows
      .map((row) =>
        row
          .map((value) => {
            const safe =
              /^[\s\uFEFF]*[=+\-@]/u.test(value) || /^[\t\r\n]/u.test(value)
                ? "'" + value
                : value;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(','),
      )
      .join('\r\n') + '\r\n'
  );
}

import { Link } from '@tanstack/react-router';
import type { DirectoryRecord } from '@crm/contracts';
import { recordTarget } from './record-target';

export function DirectoryRecordLink({
  record,
}: {
  record: Pick<DirectoryRecord, 'kind' | 'id' | 'name'>;
}) {
  return <Link {...recordTarget(record)}>{record.name}</Link>;
}

import {
  DIRECTORY_KINDS,
  DIRECTORY_LABELS,
  type DirectoryKind,
  type NaturalSearchRecord,
} from '@crm/contracts';
import { Button } from '@crm/ui';
import { DirectoryRecordLink } from './record-link';

export function DirectorySearchGroups({
  records,
  openKind,
}: {
  records: NaturalSearchRecord[];
  openKind?: (kind: DirectoryKind) => void;
}) {
  return (
    <div className="directory-search-groups">
      {DIRECTORY_KINDS.map((kind) => {
        const matches = records.filter((record) => record.kind === kind);
        return (
          matches.length > 0 && (
            <section
              className="crm-record-panel"
              key={kind}
              aria-label={DIRECTORY_LABELS[kind]}
            >
              <h2>{DIRECTORY_LABELS[kind]}</h2>
              <ul>
                {matches.map((record) => (
                  <li key={record.id}>
                    <DirectoryRecordLink record={record} />{' '}
                    {record.summary && <small>{record.summary}</small>}
                  </li>
                ))}
              </ul>
              {openKind && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openKind(kind)}
                >
                  Open {DIRECTORY_LABELS[kind].toLowerCase()} directory
                </Button>
              )}
            </section>
          )
        );
      })}
    </div>
  );
}

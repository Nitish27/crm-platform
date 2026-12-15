import type { RecordDraft } from '../stores/shell-store';

export const matchesWords = (text: string, query: string) => {
  const target = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => target.includes(word));
};

/** Reads "new contact Dana Wells" as a request to create that contact. */
export function parseCreate(query: string): RecordDraft | null {
  const match =
    /^(?:new|add|create)\s+(contact|company|lead|deal|task)(?:\s+(.*))?$/i.exec(
      query,
    );
  return match
    ? {
        kind: match[1]!.toLowerCase() as RecordDraft['kind'],
        name: match[2]?.trim() ?? '',
      }
    : null;
}

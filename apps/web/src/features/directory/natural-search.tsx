import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  DEAL_STAGE_LABELS,
  DIRECTORY_LABELS,
  LEAD_STATUS_LABELS,
  MAX_NATURAL_SEARCH_LENGTH,
  NATURAL_SEARCH_GROUP_LIMIT,
  naturalSearchInputSchema,
  type NaturalSearchFilters,
  type NaturalSearchRecord,
} from '@crm/contracts';
import { Button, Input, Label, StatusMessage } from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { searchInPlainLanguage } from './api';
import { DirectorySearchGroups } from './search-groups';

export function NaturalSearch({ context }: { context: CollaborationContext }) {
  const [query, setQuery] = useState('');
  const [validation, setValidation] = useState('');
  const search = useMutation({
    mutationFn: (phrase: string) => searchInPlainLanguage(context, phrase),
  });
  return (
    <section
      aria-label="Natural-language search"
      className="directory-natural-search"
    >
      <form
        className="collaboration-search"
        onSubmit={(event) => {
          event.preventDefault();
          const input = naturalSearchInputSchema.safeParse({ query });
          if (!input.success) {
            setValidation(
              `Enter a question of up to ${MAX_NATURAL_SEARCH_LENGTH} characters.`,
            );
            return;
          }
          setValidation('');
          search.mutate(input.data.query);
        }}
      >
        <Label htmlFor="directory-natural-query">
          What records are you looking for?
        </Label>
        <div>
          <Input
            id="directory-natural-query"
            value={query}
            maxLength={MAX_NATURAL_SEARCH_LENGTH}
            readOnly={search.isPending}
            aria-describedby={
              validation
                ? 'directory-natural-help directory-natural-error'
                : 'directory-natural-help'
            }
            aria-invalid={Boolean(validation)}
            onChange={(event) => {
              setQuery(event.target.value);
              setValidation('');
              search.reset();
            }}
          />
          <Button type="submit" disabled={search.isPending}>
            Search records
          </Button>
        </div>
        <p id="directory-natural-help" className="activity-meta">
          Try “My open deals closing this month.” The AI provider receives your
          search phrase.
        </p>
      </form>
      {validation && (
        <p role="alert" id="directory-natural-error">
          {validation}
        </p>
      )}
      <AuthFeedback error={search.error} />
      {search.isPending && <p role="status">Searching records…</p>}
      {search.data && <NaturalSearchResults {...search.data} />}
    </section>
  );
}

const sortLabels = {
  name: 'Name',
  newest: 'Newest first',
  oldest: 'Oldest first',
};

function NaturalSearchResults({
  filters,
  records,
  hasMore,
}: {
  filters: NaturalSearchFilters;
  records: NaturalSearchRecord[];
  hasMore: boolean;
}) {
  const {
    kind,
    keywords,
    owner,
    leadStatus,
    dealStatus,
    closeFrom,
    closeThrough,
    sort,
  } = filters;
  const dates =
    closeFrom && closeThrough
      ? `${closeFrom} to ${closeThrough}`
      : closeFrom
        ? `On or after ${closeFrom}`
        : closeThrough
          ? `On or before ${closeThrough}`
          : null;
  const applied = [
    [
      'Record type',
      kind === 'all' ? 'All readable records' : DIRECTORY_LABELS[kind],
    ],
    ['Keywords', keywords],
    [
      'Owner',
      owner === 'mine'
        ? 'Assigned to me'
        : owner === 'unassigned'
          ? 'Unassigned'
          : null,
    ],
    ['Lead status', leadStatus && LEAD_STATUS_LABELS[leadStatus]],
    ['Deal status', dealStatus && DEAL_STAGE_LABELS[dealStatus]],
    ['Expected close date', dates],
    ['Sort', sortLabels[sort]],
  ];
  return (
    <>
      <div className="crm-record-panel directory-natural-filters">
        <h2>Interpreted filters</h2>
        <dl>
          {applied.map(
            ([label, value]) =>
              value && (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ),
          )}
        </dl>
      </div>
      {records.length ? (
        <>
          <p role="status">
            Showing {records.length}{' '}
            {records.length === 1 ? 'record' : 'records'}.
            {hasMore &&
              ` Up to ${NATURAL_SEARCH_GROUP_LIMIT} are shown per record type. Narrow your question to see other matches.`}
          </p>
          <DirectorySearchGroups records={records} />
        </>
      ) : (
        <StatusMessage title="No matching records">
          Try a different question or search with keywords.
        </StatusMessage>
      )}
    </>
  );
}

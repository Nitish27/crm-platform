import type { useDirectoryState } from './directory-state';
import { Button, Input, Label, StatusMessage } from '@crm/ui';
import { Search } from 'lucide-react';

export function DirectorySearch({
  id,
  label,
  state,
}: {
  id: string;
  label: string;
  state: ReturnType<typeof useDirectoryState>;
}) {
  return (
    <form
      className="collaboration-search"
      onSubmit={(event) => {
        event.preventDefault();
        state.submit();
      }}
    >
      <Label htmlFor={id}>{label}</Label>
      <div>
        <Input
          id={id}
          maxLength={100}
          value={state.input}
          onChange={(event) => state.setInput(event.target.value)}
          placeholder={label}
        />
        <Button type="submit" variant="secondary">
          <Search size={15} aria-hidden="true" />
          Search
        </Button>
      </div>
    </form>
  );
}
export function DirectoryPaging({
  state,
  nextCursor,
  label,
}: {
  state: ReturnType<typeof useDirectoryState>;
  nextCursor: string | null;
  label: string;
}) {
  return (
    <nav className="workspace-pagination" aria-label={`${label} pages`}>
      <Button
        variant="secondary"
        disabled={state.page === 1}
        onClick={state.previous}
      >
        Previous
      </Button>
      <span>Page {state.page}</span>
      <Button
        variant="secondary"
        disabled={!nextCursor}
        onClick={() => {
          if (nextCursor) state.next(nextCursor);
        }}
      >
        Next
      </Button>
    </nav>
  );
}
export function DirectoryError({
  error,
  retry,
}: {
  error: Error;
  retry: () => void;
}) {
  return (
    <StatusMessage
      tone="error"
      title="Unable to load this list"
      action={<Button onClick={retry}>Try again</Button>}
    >
      {error.message}
    </StatusMessage>
  );
}

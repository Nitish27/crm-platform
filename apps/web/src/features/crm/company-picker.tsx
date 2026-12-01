import { useQuery } from '@tanstack/react-query';
import { Button, Input, Label, StatusMessage } from '@crm/ui';
import { Check } from 'lucide-react';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { useDirectoryState } from '../collaboration/directory-state';
import {
  DirectoryError,
  DirectoryPaging,
} from '../collaboration/directory-controls';
import { companiesOptions } from './queries';

export type CompanyChoice = { id: string; name: string };

export function CompanyPicker({
  context,
  selected,
  onChange,
}: {
  context: CollaborationContext;
  selected: CompanyChoice | null;
  onChange: (value: CompanyChoice | null) => void;
}) {
  const state = useDirectoryState();
  const result = useQuery(
    companiesOptions(context, state.search, state.cursor),
  );
  return (
    <fieldset className="crm-company-picker">
      <legend>
        Company <span>(optional)</span>
      </legend>
      {selected && (
        <div className="crm-selected-company">
          <span>
            <Check size={14} aria-hidden="true" /> {selected.name}
          </span>
          <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
            Unlink company
          </Button>
        </div>
      )}
      <div className="collaboration-search">
        <Label htmlFor="crm-company-search">Find a company</Label>
        <div>
          <Input
            id="crm-company-search"
            value={state.input}
            maxLength={100}
            onChange={(event) => state.setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                state.submit();
              }
            }}
          />
          <Button variant="secondary" onClick={state.submit}>
            Find
          </Button>
        </div>
      </div>
      {result.isPending ? (
        <p role="status">Loading companies…</p>
      ) : result.isError ? (
        <DirectoryError
          error={result.error}
          retry={() => (state.cursor ? state.first() : void result.refetch())}
        />
      ) : !result.data.companies.length ? (
        <StatusMessage title="No companies found">
          Try another search or continue without a company.
        </StatusMessage>
      ) : (
        <>
          <ul className="crm-company-options">
            {result.data.companies.map((company) => (
              <li key={company.id}>
                <Button
                  variant={selected?.id === company.id ? 'secondary' : 'ghost'}
                  aria-label={'Select ' + company.name}
                  aria-pressed={selected?.id === company.id}
                  onClick={() =>
                    onChange({ id: company.id, name: company.name })
                  }
                >
                  {company.name}
                </Button>
              </li>
            ))}
          </ul>
          {(result.data.nextCursor || state.page > 1) && (
            <DirectoryPaging
              state={state}
              nextCursor={result.data.nextCursor}
              label="Company choices"
            />
          )}
        </>
      )}
    </fieldset>
  );
}

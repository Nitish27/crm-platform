import { useQuery } from '@tanstack/react-query';
import { Button, Input, Label } from '@crm/ui';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import {
  DirectoryError,
  DirectoryPaging,
} from '../collaboration/directory-controls';
import { useDirectoryState } from '../collaboration/directory-state';
import { contactsOptions } from './queries';

export type ContactChoice = { id: string; name: string };
export function DealContactPicker({
  context,
  selected,
  change,
  searchId = 'deal-contact-search',
  recipient = false,
}: {
  context: CollaborationContext;
  selected: ContactChoice | null;
  change: (value: ContactChoice | null) => void;
  searchId?: string;
  recipient?: boolean;
}) {
  const state = useDirectoryState();
  const result = useQuery(contactsOptions(context, state.search, state.cursor));
  return (
    <fieldset className="crm-company-picker">
      <legend>
        {recipient ? (
          'Recipient'
        ) : (
          <>
            Contact <span>(optional)</span>
          </>
        )}
      </legend>
      {selected && (
        <div className="crm-selected-company">
          <span>{selected.name}</span>
          <Button variant="ghost" size="sm" onClick={() => change(null)}>
            Unlink contact
          </Button>
        </div>
      )}
      <div className="collaboration-search">
        <Label htmlFor={searchId}>Find a contact</Label>
        <div>
          <Input
            id={searchId}
            maxLength={100}
            value={state.input}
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
        <p role="status">Loading contacts…</p>
      ) : result.isError ? (
        <DirectoryError
          error={result.error}
          retry={() => (state.cursor ? state.first() : void result.refetch())}
        />
      ) : (
        <>
          {result.data.contacts.length > 0 ? (
            <ul className="crm-company-options" aria-label="Matching contacts">
              {result.data.contacts.map((contact) => {
                const name = [contact.firstName, contact.lastName]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <li key={contact.id}>
                    <Button
                      variant={
                        selected?.id === contact.id ? 'secondary' : 'ghost'
                      }
                      aria-pressed={selected?.id === contact.id}
                      onClick={() => change({ id: contact.id, name })}
                    >
                      {name}{' '}
                      {contact.email && (
                        <span className="crm-owner-email">{contact.email}</span>
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>No matching contacts.</p>
          )}
          {(result.data.nextCursor || state.page > 1) && (
            <DirectoryPaging
              state={state}
              nextCursor={result.data.nextCursor}
              label="Contact choices"
            />
          )}
        </>
      )}
    </fieldset>
  );
}

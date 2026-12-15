import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useLocation } from '@tanstack/react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import type { DirectoryRecord } from '@crm/contracts';
import {
  access,
  endpoints,
  poll,
  renderAt,
  startWorkspace,
} from '../../test/workspace';
import { useShellStore } from '../stores/shell-store';
import { CommandPalette } from './command-palette';

const contact = (n: number, name: string): DirectoryRecord => ({
  kind: 'contact',
  id: `00000000-0000-4000-8000-00000000001${n}`,
  name,
  summary: '',
  revision: 0,
  locked: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  owner: null,
  values: {},
});

let search: () => Promise<DirectoryRecord[]>;

beforeEach(() => {
  startWorkspace();
  useShellStore.setState({ creating: null, commandOpen: true });
  const answer = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === endpoints.access)
      return Response.json({
        ...access,
        permissions: [...access.permissions, 'directory.read'],
      });
    if (url.startsWith(`${endpoints.organization}/directory/search?`))
      return Response.json({ records: await search() });
    return answer(url);
  });
});

/** Holds the search open until the returned function delivers its records. */
function holdSearch() {
  let deliver!: (records: DirectoryRecord[]) => void;
  const records = new Promise<DirectoryRecord[]>((resolve) => {
    deliver = resolve;
  });
  search = () => records;
  return deliver;
}

async function type(text: string) {
  renderAt(
    () => (
      <>
        <CommandPalette />
        <output>{useLocation().pathname}</output>
      </>
    ),
    () => null,
  );
  // All records is listed once the workspace's grants are known.
  await screen.findByRole('option', { name: 'All records' });
  const input = screen.getByRole('combobox', { name: 'Search' });
  fireEvent.change(input, { target: { value: text } });
  await screen.findByText('Searching records…');
  return input;
}

const pressEnter = (input: HTMLElement) =>
  fireEvent.keyDown(input, { key: 'Enter' });
const openedPath = () =>
  document.querySelector('output')?.textContent ?? undefined;

it('opens the highlighted page after matching records arrive', async () => {
  const deliver = holdSearch();
  const input = await type('contacts');
  expect(screen.getByRole('option', { selected: true })).toHaveTextContent(
    'Contacts',
  );
  deliver([contact(1, 'Contacts Direct')]);
  await screen.findByRole('option', { name: /Contacts Direct/ });
  pressEnter(input);
  await waitFor(() => expect(openedPath()).toBe('/contacts'));
});

it('waits for records before Enter can create or open one', async () => {
  const deliver = holdSearch();
  const input = await type('dana');
  pressEnter(input);
  expect(useShellStore.getState().creating).toBeNull();
  deliver([contact(1, 'Dana Wells')]);
  await screen.findByRole('option', { name: /Dana Wells/ });
  pressEnter(input);
  await waitFor(() =>
    expect(openedPath()).toBe(`/contacts/${contact(1, '').id}`),
  );
});

it('opens the highlighted record after a refresh lists another first', async () => {
  const deliver = holdSearch();
  const input = await type('dana');
  deliver([contact(1, 'Dana Wells')]);
  await screen.findByRole('option', { name: /Dana Wells/ });
  search = async () => [contact(2, 'Dana Abbot'), contact(1, 'Dana Wells')];
  await poll();
  await screen.findByRole('option', { name: /Dana Abbot/ });
  pressEnter(input);
  await waitFor(() =>
    expect(openedPath()).toBe(`/contacts/${contact(1, '').id}`),
  );
});

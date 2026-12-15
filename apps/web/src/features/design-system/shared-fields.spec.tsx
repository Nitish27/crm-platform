import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { beforeAll, expect, it, vi } from 'vitest';
import {
  Checkbox,
  ComboboxField,
  DateField,
  SelectField,
  TextField,
} from '@crm/ui';

beforeAll(() => {
  // jsdom lacks the layout APIs that the popovers rely on.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => {};
});

it('connects a field to its hint, then to its error', () => {
  const { rerender } = render(
    <TextField id="name" label="Name" hint="Your full name" />,
  );
  const input = screen.getByLabelText('Name');
  expect(input).toHaveAccessibleDescription('Your full name');
  expect(input).not.toBeInvalid();
  rerender(
    <TextField id="name" label="Name" hint="Your full name" error="Required" />,
  );
  expect(input).toBeInvalid();
  expect(input).toHaveAccessibleDescription('Required');
});

it('submits select and calendar values through form registration', async () => {
  const submitted = vi.fn();
  function Example() {
    const form = useForm({
      defaultValues: { stage: '', closes: '2027-01-12' },
    });
    return (
      <form onSubmit={form.handleSubmit((values) => submitted(values))}>
        <SelectField
          label="Stage"
          placeholder="Any"
          options={[{ value: 'won', label: 'Won' }]}
          {...form.register('stage')}
        />
        <DateField label="Closes" {...form.register('closes')} />
        <button type="submit">Save</button>
      </form>
    );
  }
  render(<Example />);
  fireEvent.change(screen.getByLabelText('Stage'), {
    target: { value: 'won' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Open calendar' }));
  fireEvent.click(
    await screen.findByRole('button', { name: /January 20th, 2027/ }),
  );
  expect(screen.getByLabelText('Closes')).toHaveValue('2027-01-20');
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(submitted).toHaveBeenCalledWith({
      stage: 'won',
      closes: '2027-01-20',
    }),
  );
});

it('keeps the time when the calendar changes a date and time', async () => {
  function Example() {
    const [value, setValue] = useState('2027-06-01T14:45');
    return (
      <DateField
        label="Starts"
        time
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    );
  }
  render(<Example />);
  fireEvent.click(screen.getByRole('button', { name: 'Open calendar' }));
  fireEvent.click(
    await screen.findByRole('button', { name: /June 9th, 2027/ }),
  );
  expect(screen.getByLabelText('Starts')).toHaveValue('2027-06-09T14:45');
});

it('searches labels, never ids, and clears the choice', async () => {
  const changed = vi.fn();
  render(
    <ComboboxField
      label="Company"
      value="abc-1"
      clearLabel="No company"
      onValueChange={changed}
      options={[
        { value: 'abc-1', label: 'Harbor & Pine' },
        { value: 'abc-2', label: 'Kestrel', description: 'Retail' },
      ]}
    />,
  );
  const trigger = screen.getByRole('combobox', { name: 'Company' });
  expect(trigger).toHaveTextContent('Harbor & Pine');
  fireEvent.click(trigger);
  const search = await screen.findByPlaceholderText('Search');
  fireEvent.change(search, { target: { value: 'abc' } });
  expect(screen.getByText('No matches')).toBeVisible();
  fireEvent.change(search, { target: { value: 'retail' } });
  fireEvent.click(screen.getByRole('option', { name: /Kestrel/ }));
  expect(changed).toHaveBeenLastCalledWith('abc-2');
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole('option', { name: 'No company' }));
  expect(changed).toHaveBeenLastCalledWith('');
});

it('keeps showing a choice found by a server search once the search clears', async () => {
  const people = [
    { value: 'id-1', label: 'Adam First' },
    { value: 'id-2', label: 'Zed Last' },
  ];
  function Form() {
    const [value, setValue] = useState('');
    const [search, setSearch] = useState('');
    return (
      <>
        <ComboboxField
          label="Person"
          value={value}
          onValueChange={setValue}
          selectedLabel="Current selection"
          search={search}
          onSearchChange={setSearch}
          // Like a paged API: without a search, only the first page is loaded.
          options={search ? people.slice(1) : people.slice(0, 1)}
        />
        <button onClick={() => setValue('id-3')}>Load another record</button>
      </>
    );
  }
  render(<Form />);
  const trigger = screen.getByRole('combobox', { name: 'Person' });
  fireEvent.click(trigger);
  fireEvent.change(await screen.findByPlaceholderText('Search'), {
    target: { value: 'zed' },
  });
  fireEvent.click(await screen.findByRole('option', { name: 'Zed Last' }));
  expect(trigger).toHaveTextContent('Zed Last');
  // A value set from outside is not the remembered choice.
  fireEvent.click(screen.getByText('Load another record'));
  expect(trigger).toHaveTextContent('Current selection');
});

it('shows a failed server search instead of an empty list', async () => {
  render(
    <ComboboxField
      label="Contact"
      value=""
      onValueChange={() => {}}
      options={[]}
      search=""
      onSearchChange={() => {}}
      loadError="Unable to load contacts"
    />,
  );
  fireEvent.click(screen.getByRole('combobox', { name: 'Contact' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Unable to load contacts',
  );
  expect(screen.queryByText('No matches')).toBeNull();
});

it('shows a partly selected checkbox as mixed', () => {
  const { rerender } = render(<Checkbox aria-label="Select page" />);
  rerender(<Checkbox aria-label="Select page" indeterminate />);
  expect(screen.getByRole('checkbox')).toBePartiallyChecked();
});

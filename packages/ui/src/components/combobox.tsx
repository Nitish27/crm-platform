import { useState, type Ref } from 'react';
import { Command } from 'cmdk';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useFieldControl } from '../lib/field-control';
import { cn } from '../lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

export type ComboboxOption = {
  value: string;
  label: string;
  description?: string | undefined;
  disabled?: boolean;
};

type ComboboxProps = {
  id?: string | undefined;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly ComboboxOption[];
  /** Label for a value that was neither loaded nor chosen here. */
  selectedLabel?: string | undefined;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Adds a first choice that clears the value. */
  clearLabel?: string;
  disabled?: boolean;
  className?: string | undefined;
  'aria-label'?: string;
  'aria-describedby'?: string | undefined;
  /** Supply both to search on the server instead of filtering locally. */
  search?: string;
  onSearchChange?: (search: string) => void;
  loading?: boolean;
  /** Shown instead of results, for example a failed request. */
  error?: string | undefined;
  /** More matches exist than were loaded. */
  hasMore?: boolean;
  onBlur?: () => void;
  ref?: Ref<HTMLButtonElement>;
};

/** Matches every typed word against the label, never against internal ids. */
function matchLabel(_value: string, search: string, keywords: string[] = []) {
  const text = keywords.join(' ').toLowerCase();
  const query = search.trim().toLowerCase();
  if (text.startsWith(query)) return 1;
  return query.split(/\s+/).every((word) => text.includes(word)) ? 0.5 : 0;
}

export function Combobox({
  value,
  onValueChange,
  options,
  selectedLabel,
  placeholder = 'Choose an option',
  searchPlaceholder = 'Search',
  emptyText = 'No matches',
  clearLabel,
  disabled,
  className,
  search,
  onSearchChange,
  loading = false,
  error,
  hasMore = false,
  onBlur,
  ref,
  ...props
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  // A server search drops its results when it clears, so keep the chosen one.
  const [chosen, setChosen] = useState<ComboboxOption>();
  const control = useFieldControl(props);
  const remote = onSearchChange !== undefined;
  const current = [...options, ...(chosen ? [chosen] : [])].find(
    (option) => option.value === value,
  );
  const text = current?.label ?? (value ? (selectedLabel ?? value) : '');
  const toggle = (next: boolean) => {
    setOpen(next);
    if (!next) {
      onSearchChange?.('');
      onBlur?.();
    }
  };
  const choose = (next: string) => {
    setChosen(options.find((option) => option.value === next));
    onValueChange(next);
    toggle(false);
  };
  return (
    <Popover modal open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <button
          ref={ref}
          type="button"
          role="combobox"
          data-slot="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn('ui-input ui-combobox', className)}
          {...(control as object)}
        >
          <span data-placeholder={text ? undefined : ''}>
            {text || placeholder}
          </span>
          <ChevronsUpDown size={15} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="ui-combobox-popover">
        <Command
          loop
          label={searchPlaceholder}
          shouldFilter={!remote}
          filter={matchLabel}
          vimBindings={false}
        >
          <Command.Input
            autoFocus
            className="ui-combobox-search"
            placeholder={searchPlaceholder}
            maxLength={100}
            {...(remote
              ? { value: search ?? '', onValueChange: onSearchChange }
              : {})}
          />
          <Command.List
            className="ui-combobox-list"
            label="Choices"
            aria-busy={loading}
          >
            {error ? (
              <p className="ui-combobox-note" role="alert">
                {error}
              </p>
            ) : loading ? (
              <p className="ui-combobox-note" role="status">
                Loading…
              </p>
            ) : (
              <>
                <Command.Empty className="ui-combobox-note">
                  {emptyText}
                </Command.Empty>
                {clearLabel && value && !search && (
                  <Command.Item
                    className="ui-combobox-option"
                    value={clearLabel}
                    keywords={[clearLabel]}
                    onSelect={() => choose('')}
                  >
                    {clearLabel}
                  </Command.Item>
                )}
                {options.map((option) => (
                  <Command.Item
                    key={option.value}
                    className="ui-combobox-option"
                    value={option.value}
                    keywords={[option.label, option.description ?? '']}
                    disabled={option.disabled ?? false}
                    onSelect={() => choose(option.value)}
                  >
                    <span>
                      {option.label}
                      {option.description && (
                        <small>{option.description}</small>
                      )}
                    </span>
                    {option.value === value && (
                      <Check size={15} aria-label="Selected" />
                    )}
                  </Command.Item>
                ))}
                {hasMore && (
                  <p className="ui-combobox-note">
                    Type to narrow the list and see more.
                  </p>
                )}
              </>
            )}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

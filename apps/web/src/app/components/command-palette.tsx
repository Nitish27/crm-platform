import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  Button,
  Command,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@crm/ui';
import {
  Laptop,
  Moon,
  Plus,
  Search,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react';
import { changeTheme } from '../../features/appearance/preference-actions';
import { noWorkspaceContext } from '../../features/collaboration/use-workspace-context';
import { useWorkspaceNavigation } from '../../features/collaboration/use-workspace-navigation';
import { creatableRecords } from '../../features/crm/creatable-records';
import { searchOptions } from '../../features/directory/api';
import { recordKinds } from '../../features/directory/record-kinds';
import { recordTarget } from '../../features/directory/record-target';
import { useSettingsLinks } from '../../features/settings/use-settings-links';
import { restoreCommandFocus, useShellStore } from '../stores/shell-store';
import { useSearchInput } from '../use-search-input';
import { matchesWords, parseCreate } from './command-results';

type Result = {
  id: string;
  label: string;
  detail?: string;
  icon: LucideIcon;
  run: () => void;
};

const themes = [
  { theme: 'light', icon: Sun, words: 'day bright' },
  { theme: 'dark', icon: Moon, words: 'night' },
  { theme: 'system', icon: Laptop, words: 'automatic device' },
] as const;

export function CommandPalette() {
  const open = useShellStore((state) => state.commandOpen);
  const setOpen = useShellStore((state) => state.setCommandOpen);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="command-dialog"
        showClose={false}
        onCloseAutoFocus={restoreCommandFocus}
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">
          Find a record or page, create a record, or change the theme.
        </DialogDescription>
        <SearchResults />
      </DialogContent>
    </Dialog>
  );
}

function SearchResults() {
  const navigate = useNavigate();
  const { context, groups, settings } = useWorkspaceNavigation();
  const settingsLinks = useSettingsLinks();
  const { input, setInput, search, settling } = useSearchInput();
  const query = input.trim();
  const canSearch = Boolean(
    context?.access.permissions.includes('directory.read'),
  );
  const found = useQuery({
    ...searchOptions(context ?? noWorkspaceContext, search),
    enabled: canSearch && search.length > 1,
  });
  const searching =
    canSearch && query.length > 1 && (settling || found.isPending);
  // Results for earlier text must never be shown, or opened, for newer text.
  const records =
    canSearch && query.length > 1 && !searching
      ? (found.data?.records ?? [])
      : [];

  const go = (visit: () => Promise<void>) => {
    useShellStore.getState().closeForNavigation();
    void visit();
  };
  const pages = [
    ...groups.flatMap(({ items }) => items),
    ...(settings ? settingsLinks : []),
  ].map(({ to, title, icon }): Result => ({
    id: 'page:' + to,
    label: title,
    icon,
    run: () => go(() => navigate({ to })),
  }));
  const request = parseCreate(query);
  const creates = (context ? creatableRecords(context) : [])
    .filter(({ kind }) => !request || kind === request.kind)
    .map(({ kind, title }): Result => {
      const name = request ? request.name : query;
      return {
        id: 'create:' + kind,
        label: name
          ? `Create ${title.toLowerCase()} “${name}”`
          : `Create ${title.toLowerCase()}`,
        icon: Plus,
        run: () => useShellStore.getState().startCreating({ kind, name }),
      };
    });
  const appearance = themes
    .filter(({ theme, words }) =>
      matchesWords(`use ${theme} theme ${words}`, query),
    )
    .map(({ theme, icon }): Result => ({
      id: 'theme:' + theme,
      label: `Use ${theme} theme`,
      icon,
      run: () => {
        changeTheme(theme);
        useShellStore.getState().setCommandOpen(false);
      },
    }));
  const pageSection = {
    heading: 'Go to',
    results: pages.filter(({ label }) => matchesWords(`go to ${label}`, query)),
  };
  const createSection = { heading: 'Create', results: creates };
  // Records arrive late, so they go below what is already listed, and what
  // belongs below them waits. Otherwise they would move the result Enter opens.
  const recordSections = [
    {
      heading: 'Records',
      results: records.map((record): Result => ({
        id: `record:${record.kind}:${record.id}`,
        label: record.name,
        detail: [record.summary, recordKinds[record.kind].title]
          .filter(Boolean)
          .join(' · '),
        icon: recordKinds[record.kind].icon,
        run: () => go(() => navigate(recordTarget(record))),
      })),
    },
    ...(request ? [] : [createSection]),
    { heading: 'Appearance', results: appearance },
  ];
  const sections = [
    // "New contact …" asks for one thing, so it comes before anything else.
    ...(request ? [createSection] : []),
    pageSection,
    ...(searching ? [] : recordSections),
  ].filter(({ results }) => results.length);

  // Keep the first result ready for Enter until the person moves the selection.
  const [choice, setChoice] = useState<{ query: string; id: string }>();
  const ids = sections.flatMap(({ results }) => results.map(({ id }) => id));
  const active =
    choice?.query === query && ids.includes(choice.id)
      ? choice.id
      : (ids[0] ?? '');
  // Hold it by id, so refreshed records cannot put another result in its place.
  if (active && (choice?.query !== query || choice.id !== active))
    setChoice({ query, id: active });
  const [moving, setMoving] = useState(false);
  return (
    <Command
      loop
      label="Search"
      vimBindings={false}
      shouldFilter={false}
      value={active}
      onValueChange={(id) => {
        if (moving) setChoice({ query, id });
      }}
      onKeyDownCapture={(event) =>
        setMoving(['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key))
      }
      onPointerMoveCapture={() => setMoving(true)}
    >
      <div className="command-search">
        <Search size={19} aria-hidden="true" />
        <Command.Input
          autoFocus
          aria-label="Search"
          placeholder={
            canSearch ? 'Search people, companies, deals' : 'Search pages'
          }
          maxLength={100}
          value={input}
          onValueChange={setInput}
        />
        <DialogClose asChild>
          <Button variant="ghost" size="icon" aria-label="Close search">
            <X size={17} aria-hidden="true" />
          </Button>
        </DialogClose>
      </div>
      <Command.List label="Results" aria-busy={searching}>
        {searching && <Note>Searching records…</Note>}
        {!searching && found.isError && (
          <Note alert>
            Records could not be searched. {found.error.message}
          </Note>
        )}
        {!searching &&
          found.isSuccess &&
          query.length > 1 &&
          !records.length && <Note>No records match “{query}”.</Note>}
        {!ids.length && !searching && <Note>Nothing matches “{query}”.</Note>}
        {sections.map(({ heading, results }) => (
          <Command.Group key={heading} heading={heading}>
            {results.map(({ id, label, detail, icon: Icon, run }) => (
              <Command.Item key={id} value={id} onSelect={run}>
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span>
                {detail && <small>{detail}</small>}
              </Command.Item>
            ))}
          </Command.Group>
        ))}
      </Command.List>
    </Command>
  );
}

function Note({ children, alert }: { children: ReactNode; alert?: boolean }) {
  return (
    <p className="command-note" role={alert ? 'alert' : 'status'}>
      {children}
    </p>
  );
}

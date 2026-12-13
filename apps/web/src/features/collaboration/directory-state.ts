import { useState } from 'react';
export function useDirectoryState(initialSearch = '') {
  const [input, setInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  return {
    input,
    setInput,
    search,
    cursor: cursors.at(-1),
    page: cursors.length,
    submit: () => {
      setSearch(input.trim());
      setCursors([undefined]);
    },
    applySearch: (value: string) => {
      setInput(value);
      setSearch(value.trim());
      setCursors([undefined]);
    },
    first: () => setCursors([undefined]),
    previous: () => setCursors((value) => value.slice(0, -1)),
    next: (cursor: string) => setCursors((value) => [...value, cursor]),
  };
}

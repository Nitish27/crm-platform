import { useState } from 'react';
export function useDirectoryState() {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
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
    first: () => setCursors([undefined]),
    previous: () => setCursors((value) => value.slice(0, -1)),
    next: (cursor: string) => setCursors((value) => [...value, cursor]),
  };
}

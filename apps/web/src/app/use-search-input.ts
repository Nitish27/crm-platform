import { useEffect, useState } from 'react';

/** Search text for a picker: `input` follows typing, `search` waits for a pause. */
export function useSearchInput(delay = 200) {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), delay);
    return () => clearTimeout(timer);
  }, [input, delay]);
  return { input, setInput, search, settling: input.trim() !== search };
}

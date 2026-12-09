import { useEffect, useState } from 'react';
export function useLinkToken() {
  const [link, setLink] = useState(() => {
    const value =
      new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    return { token: /^[a-f0-9]{64}$/.test(value) ? value : '', revision: 0 };
  });
  useEffect(() => {
    const capture = () => {
      if (!window.location.hash) return;
      const value =
        new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
      setLink((previous) => ({
        token: /^[a-f0-9]{64}$/.test(value) ? value : '',
        revision: previous.revision + 1,
      }));
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      );
    };
    capture();
    window.addEventListener('hashchange', capture);
    window.addEventListener('popstate', capture);
    return () => {
      window.removeEventListener('hashchange', capture);
      window.removeEventListener('popstate', capture);
    };
  }, []);
  return {
    ...link,
    clearToken: () => setLink((previous) => ({ ...previous, token: '' })),
  };
}

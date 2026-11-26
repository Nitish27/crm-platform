import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FoundationPage } from './foundation-page';

afterEach(() => vi.unstubAllGlobals());

it('recovers from an unavailable API when the user retries', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'ok',
            timestamp: '2026-11-26T10:00:00.000Z',
            dependencies: { database: 'up', redis: 'up' },
          }),
          { status: 200 },
        ),
      ),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <FoundationPage />
    </QueryClientProvider>,
  );
  expect(
    await screen.findByText('Unable to check services'),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
  expect(
    await screen.findByText('Everything is connected'),
  ).toBeInTheDocument();
  client.clear();
});

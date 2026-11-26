import { afterEach, describe, expect, it, vi } from 'vitest';
import { getReadiness } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('readiness boundary', () => {
  it('preserves a valid degraded response so the UI can show dependency failures', async () => {
    const body = {
      status: 'degraded',
      timestamp: '2026-11-26T10:00:00.000Z',
      dependencies: { database: 'down', redis: 'up' },
    };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify(body), { status: 503 })),
    );
    await expect(getReadiness()).resolves.toEqual(body);
  });

  it('rejects malformed health data instead of displaying a false success', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ status: 'ok' }), { status: 200 }),
        ),
    );
    await expect(getReadiness()).rejects.toThrow('unexpected response');
  });

  it('rejects server failures that are not dependency readiness responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response('Internal failure', { status: 500 })),
    );
    await expect(getReadiness()).rejects.toThrow('Unable to reach the API');
  });
});

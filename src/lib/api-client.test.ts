// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBooking, getStats } from './api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = 'reloop_csrf=; Max-Age=0; path=/';
});

describe('authenticated api request', () => {
  it('sends cookies and the CSRF token on mutations', async () => {
    document.cookie = 'reloop_csrf=token%20abc; path=/';
    const fetchMock = vi.fn(async () => jsonResponse({ data: { reference: 'RL-1' } }, 201));
    vi.stubGlobal('fetch', fetchMock);

    await createBooking({} as never);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings',
      expect.objectContaining({
        credentials: 'include',
        headers: expect.objectContaining({ 'X-CSRF-Token': 'token abc' }),
      }),
    );
  });

  it('does not send a CSRF header on reads', async () => {
    document.cookie = 'reloop_csrf=token-abc; path=/';
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse({ data: { activeBookings: 1 } }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await getStats();

    const options = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(options?.credentials).toBe('include');
    expect((options?.headers as Record<string, string>)['X-CSRF-Token']).toBeUndefined();
  });

  it('rethrows an ApiError thrown by the transport unchanged', async () => {
    const { ApiError } = await import('./api');
    const original = new ApiError('Nope', 418, 'teapot');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw original;
      }),
    );

    await expect(getStats()).rejects.toBe(original);
  });
});

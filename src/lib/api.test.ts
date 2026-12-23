import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  cancelBooking,
  createBooking,
  getAvailability,
  getStats,
  lookupBooking,
} from './api';
import type { Booking, BookingRequest } from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('unwraps data from a successful availability request', async () => {
    const payload = { method: 'studio', label: 'Next 14 days', days: [] };
    const fetchMock = vi.fn(async () => jsonResponse({ data: payload }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getAvailability('studio')).resolves.toEqual(payload);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/availability?method=studio',
      expect.objectContaining({ headers: { 'Content-Type': 'application/json' } }),
    );
  });

  it('sends JSON POST bodies for booking, lookup and cancellation', async () => {
    const booking = { reference: 'RL-TEST1234' } as Booking;
    const fetchMock = vi.fn(async () => jsonResponse({ data: booking }, 201));
    vi.stubGlobal('fetch', fetchMock);

    const request = { repairId: 'phone-screen' } as BookingRequest;
    await expect(createBooking(request)).resolves.toEqual(booking);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/bookings',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(request) }),
    );

    await expect(lookupBooking('RL-TEST1234', 'ada@example.com')).resolves.toEqual(booking);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/bookings/lookup',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ reference: 'RL-TEST1234', email: 'ada@example.com' }),
      }),
    );

    await expect(cancelBooking('RL/TEST 12', 'ada@example.com')).resolves.toEqual(booking);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/bookings/RL%2FTEST%2012/cancel',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ email: 'ada@example.com' }) }),
    );
  });

  it('returns stats data', async () => {
    const stats = { activeBookings: 3 } as never;
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ data: stats })));
    await expect(getStats()).resolves.toEqual(stats);
  });

  it('turns structured API errors into ApiError instances', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(
          {
            error: {
              code: 'validation_error',
              message: 'Please check the highlighted fields.',
              details: [{ field: 'email', message: 'Enter a valid email address' }],
            },
          },
          422,
        ),
      ),
    );

    await expect(createBooking({} as BookingRequest)).rejects.toMatchObject({
      name: 'ApiError',
      status: 422,
      code: 'validation_error',
      message: 'Please check the highlighted fields.',
      details: [{ field: 'email', message: 'Enter a valid email address' }],
    });
  });

  it('falls back to a generic message when the error body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('oops', { status: 500 })));

    await expect(getStats()).rejects.toMatchObject({
      status: 500,
      code: 'request_failed',
      message: 'Something went wrong. Please try again.',
    });
  });

  it('rejects with invalid_response when success JSON has no data key', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ ok: true })));

    const error = await getStats().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'invalid_response', status: 200 });
  });

  it('wraps network failures in a friendly ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    await expect(getAvailability('postal')).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
      message: "We couldn't reach the booking service. Check your connection and try again.",
    });
  });
});

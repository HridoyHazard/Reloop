// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { getAvailability } from './api';
import { useAvailability } from './useAvailability';
import type { AvailabilityResponse } from '../types';

vi.mock('./api', () => ({
  getAvailability: vi.fn(),
}));

const mockedGetAvailability = vi.mocked(getAvailability);

const response: AvailabilityResponse = {
  method: 'studio',
  label: 'Next 14 days',
  days: [{ date: '2026-12-23', dayOfWeek: 3, slots: [{ time: '10:00', available: true, remaining: 2 }] }],
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('useAvailability', () => {
  it('loads availability and clears the loading flag', async () => {
    mockedGetAvailability.mockResolvedValueOnce(response);

    const { result } = renderHook(() => useAvailability('studio'));
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual(response);
    expect(result.current.error).toBeNull();
    expect(mockedGetAvailability).toHaveBeenCalledWith('studio', expect.any(AbortSignal));
  });

  it('exposes a friendly error and recovers on retry', async () => {
    mockedGetAvailability
      .mockRejectedValueOnce(new Error('Service unavailable'))
      .mockResolvedValueOnce(response);

    const { result } = renderHook(() => useAvailability('studio'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Service unavailable');
    expect(result.current.data).toBeNull();

    act(() => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.data).toEqual(response));
    expect(result.current.error).toBeNull();
    expect(mockedGetAvailability).toHaveBeenCalledTimes(2);
  });

  it('uses a fallback message for non-Error rejections', async () => {
    mockedGetAvailability.mockRejectedValueOnce('nope');

    const { result } = renderHook(() => useAvailability('postal'));
    await waitFor(() => expect(result.current.error).toBe('We could not load available times.'));
  });

  it('ignores aborted requests on unmount', async () => {
    let rejectRequest: (reason?: unknown) => void = () => {};
    mockedGetAvailability.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectRequest = reject;
        }),
    );

    const { unmount } = renderHook(() => useAvailability('popup'));
    unmount();
    rejectRequest(new DOMException('Aborted', 'AbortError'));

    await Promise.resolve();
    expect(mockedGetAvailability).toHaveBeenCalledTimes(1);
  });

  it('does not fetch until enabled, then loads when it becomes enabled', async () => {
    mockedGetAvailability.mockResolvedValueOnce(response);

    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useAvailability('studio', enabled),
      { initialProps: { enabled: false } },
    );
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeNull();
    expect(mockedGetAvailability).not.toHaveBeenCalled();

    rerender({ enabled: true });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toEqual(response));
    expect(mockedGetAvailability).toHaveBeenCalledTimes(1);
  });
});

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { getStats } from './api';
import { useStats } from './useStats';
import type { Stats } from '../types';

vi.mock('./api', () => ({
  getStats: vi.fn(),
}));

const mockedGetStats = vi.mocked(getStats);

const stats = {
  activeBookings: 4,
  plannedRepairs: 220,
  progressPercent: 2,
  impact: {
    logged: { ewasteKg: 0.8, co2eKg: 48 },
    yearOneTarget: { ewasteKg: 44, co2eKg: 2640 },
    assumptions: { ewasteKgPerRepair: 0.2, co2eKgPerRepair: 12, note: 'Illustrative' },
  },
} as Stats;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('useStats', () => {
  it('loads impact stats', async () => {
    mockedGetStats.mockResolvedValueOnce(stats);

    const { result } = renderHook(() => useStats());
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual(stats);
    expect(result.current.error).toBeNull();
  });

  it('shows the error message and can refresh successfully', async () => {
    mockedGetStats.mockRejectedValueOnce(new Error('Stats offline')).mockResolvedValueOnce(stats);

    const { result } = renderHook(() => useStats());
    await waitFor(() => expect(result.current.error).toBe('Stats offline'));

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.error).toBeNull();
    expect(result.current.data).toEqual(stats);
  });

  it('uses a fallback message for non-Error failures', async () => {
    mockedGetStats.mockRejectedValueOnce(undefined);

    const { result } = renderHook(() => useStats());
    await waitFor(() => expect(result.current.error).toBe('Impact data is unavailable right now.'));
  });
});

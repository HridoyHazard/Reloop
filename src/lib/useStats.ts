import { useCallback, useEffect, useState } from 'react';
import { getStats } from './api';
import type { Stats } from '../types';

interface StatsResult {
  token: number;
  data: Stats | null;
  error: string | null;
}

const EMPTY_RESULT: StatsResult = { token: -1, data: null, error: null };

export function useStats() {
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<StatsResult>(EMPTY_RESULT);

  useEffect(() => {
    let active = true;

    getStats()
      .then((data) => {
        if (active) setResult({ token: reloadToken, data, error: null });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setResult({
          token: reloadToken,
          data: null,
          error: err instanceof Error ? err.message : 'Impact data is unavailable right now.',
        });
      });

    return () => {
      active = false;
    };
  }, [reloadToken]);

  const refresh = useCallback(async () => {
    setReloadToken((value) => value + 1);
  }, []);

  const loading = result.token !== reloadToken;

  return {
    data: loading ? null : result.data,
    loading,
    error: loading ? null : result.error,
    refresh,
  };
}

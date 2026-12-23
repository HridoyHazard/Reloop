import { useCallback, useEffect, useState } from 'react';
import { getAvailability } from './api';
import type { AvailabilityResponse, MethodId } from '../types';

interface AvailabilityResult {
  key: string;
  data: AvailabilityResponse | null;
  error: string | null;
}

const EMPTY_RESULT: AvailabilityResult = { key: '', data: null, error: null };

export function useAvailability(method: MethodId) {
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${method}:${reloadToken}`;
  const [result, setResult] = useState<AvailabilityResult>(EMPTY_RESULT);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    getAvailability(method, controller.signal)
      .then((response) => {
        if (active) setResult({ key: requestKey, data: response, error: null });
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setResult({
          key: requestKey,
          data: null,
          error: err instanceof Error ? err.message : 'We could not load available times.',
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [method, requestKey]);

  const retry = useCallback(() => setReloadToken((value) => value + 1), []);
  const loading = result.key !== requestKey;

  return {
    data: loading ? null : result.data,
    loading,
    error: loading ? null : result.error,
    retry,
  };
}

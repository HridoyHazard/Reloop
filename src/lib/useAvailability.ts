import { useCallback, useEffect, useState } from 'react';
import { getAvailability } from './api';
import type { AvailabilityResponse, MethodId } from '../types';

interface AvailabilityResult {
  key: string;
  data: AvailabilityResponse | null;
  error: string | null;
}

const EMPTY_RESULT: AvailabilityResult = { key: '', data: null, error: null };

export function useAvailability(method: MethodId, enabled = true) {
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = enabled ? `${method}:${reloadToken}` : '';
  const [result, setResult] = useState<AvailabilityResult>(EMPTY_RESULT);

  useEffect(() => {
    if (!enabled) return undefined;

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
  }, [enabled, method, requestKey]);

  const retry = useCallback(() => setReloadToken((value) => value + 1), []);
  const loading = enabled && result.key !== requestKey;

  return {
    data: enabled && !loading ? result.data : null,
    loading,
    error: enabled && !loading ? result.error : null,
    retry,
  };
}

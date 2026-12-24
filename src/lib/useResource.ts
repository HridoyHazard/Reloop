import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api';

interface ResourceEntry<T> {
  key: string;
  data: T | null;
  error: string | null;
  status: number | null;
}

export interface Resource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  status: number | null;
  retry: () => void;
  setData: (updater: (previous: T | null) => T | null) => void;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Small data-loading helper for dashboard pages: keys a request by the current
 * query/attempt, keeps the previous result out of the loading state when the
 * key changes, and exposes `retry` plus a local `setData` for mutations.
 *
 * The loader is read from a ref so an inline closure does not re-run the
 * request on every render; include everything that affects the request in `key`.
 */
export function useResource<T>(
  key: string,
  loader: () => Promise<T>,
  fallbackMessage: string,
): Resource<T> {
  const [attempt, setAttempt] = useState(0);
  const [entry, setEntry] = useState<ResourceEntry<T> | null>(null);
  const loaderRef = useRef(loader);

  useEffect(() => {
    loaderRef.current = loader;
  });

  const requestKey = `${key}|${attempt}`;

  useEffect(() => {
    let active = true;
    const currentKey = requestKey;
    loaderRef
      .current()
      .then((data) => {
        if (active) setEntry({ key: currentKey, data, error: null, status: null });
      })
      .catch((error: unknown) => {
        if (active) {
          setEntry({
            key: currentKey,
            data: null,
            error: errorText(error, fallbackMessage),
            status: error instanceof ApiError ? error.status : null,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [requestKey, fallbackMessage]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const setData = useCallback(
    (updater: (previous: T | null) => T | null) => {
      setEntry((previous) => {
        if (!previous || previous.key !== requestKey) return previous;
        return { ...previous, data: updater(previous.data) };
      });
    },
    [requestKey],
  );

  const current = entry && entry.key === requestKey ? entry : null;

  return {
    data: current?.data ?? null,
    loading: !current,
    error: current?.error ?? null,
    status: current?.status ?? null,
    retry,
    setData,
  };
}

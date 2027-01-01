'use client';

import { useCallback, useEffect, useState } from 'react';
import type { z } from 'zod';
import { ApiCallError, apiGet, errorMessage } from './api-client';
import { useSession } from './session';

/** Loads one API resource when the screen opens. `schema` must be a constant defined outside the component. */
export function useResource<T extends z.ZodType>(path: string, schema: T) {
  const { leave } = useSession();
  const [state, setState] = useState<{ data?: z.output<T>; error?: string }>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    apiGet(path, schema, abort.signal).then(
      (data) => {
        if (!abort.signal.aborted) setState({ data });
      },
      (error: unknown) => {
        if (abort.signal.aborted) return;
        if (error instanceof ApiCallError && error.code === 'AUTH_REQUIRED') leave();
        else setState((current) => ({ ...current, error: errorMessage(error) }));
      },
    );
    return () => abort.abort();
  }, [path, schema, attempt, leave]);

  const retry = useCallback(() => {
    setState({});
    setAttempt((n) => n + 1);
  }, []);
  /** Loads again while the current data stays on screen. */
  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry, refresh };
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import type { z } from 'zod';
import { ApiCallError, apiGet, errorMessage } from './api-client';
import { useSession } from './session';

/**
 * Loads a long list page by page. `path` already has its search parameters; `schema` must be a
 * constant. While another search loads, the previous list stays on screen.
 */
export function usePages<Page extends { items: unknown[]; total: number }>(path: string, schema: z.ZodType<Page>) {
  const { leave } = useSession();
  const [state, setState] = useState<{ path?: string; data?: Page; error?: string }>({});
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const fail = useCallback(
    (error: unknown) => {
      if (error instanceof ApiCallError && error.code === 'AUTH_REQUIRED') leave();
      else setState((current) => ({ ...current, path, error: errorMessage(error) }));
    },
    [leave, path],
  );

  useEffect(() => {
    const abort = new AbortController();
    apiGet(path, schema, abort.signal).then(
      (data) => {
        if (!abort.signal.aborted) setState({ path, data });
      },
      (error: unknown) => {
        if (!abort.signal.aborted) fail(error);
      },
    );
    return () => abort.abort();
  }, [path, schema, attempt, fail]);

  const { data } = state;
  async function more() {
    if (!data || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await apiGet(`${path}&offset=${data.items.length}`, schema);
      // Ignored when the search changed meanwhile.
      setState((current) => (current.data === data ? { path, data: { ...next, items: [...data.items, ...next.items] } } : current));
    } catch (error) {
      fail(error);
    } finally {
      setLoadingMore(false);
    }
  }

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return {
    data,
    error: state.error,
    /** True until the list on screen answers the current search. */
    loading: state.path !== path,
    hasMore: Boolean(data && data.items.length < data.total),
    loadingMore,
    more,
    reload,
  };
}

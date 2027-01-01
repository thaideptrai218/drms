'use client';

import { type CatalogPoint, type ScanCatalog, scanCatalogSchema } from '@drms/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { ApiCallError, apiGet, errorMessage } from './api-client';
import { readLocal, writeLocal } from './local-store';
import { useSession } from './session';
import { applyMoves } from './trip-moves';
import { useTripMoves } from './use-trip-moves';

export const catalogKey = (userId: string) => `catalog:${userId}`;

/** `readAt` is from before the question was sent, so whatever happened later is known to be newer. */
const savedSchema = z.object({ readAt: z.number(), catalog: scanCatalogSchema });
type Saved = z.infer<typeof savedSchema>;

/**
 * Customers and open invoices, kept on the phone so that scanning works without a network. The
 * saved copy shows at once; a fresh one replaces it as soon as it arrives.
 */
export function useScanCatalog() {
  const { me, leave } = useSession();
  const { state: moves } = useTripMoves();
  const key = catalogKey(me.id);
  const [saved, setSaved] = useState<Saved>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const pointChanges = useRef(0);

  useEffect(() => {
    const abort = new AbortController();
    void readLocal(key).then((stored) => {
      const known = savedSchema.safeParse(stored);
      if (known.success && !abort.signal.aborted) setSaved((current) => current ?? known.data);
    });
    const readAt = Date.now();
    const before = pointChanges.current;
    apiGet('/scan/catalog', scanCatalogSchema, abort.signal).then(
      (catalog) => {
        if (abort.signal.aborted) return;
        // A place was changed while this was on its way; ask again instead of showing the old one.
        if (pointChanges.current !== before) return setAttempt((n) => n + 1);
        setSaved({ readAt, catalog });
        setError('');
        void writeLocal(key, { readAt, catalog });
      },
      (failure: unknown) => {
        if (abort.signal.aborted) return;
        if (failure instanceof ApiCallError && failure.code === 'AUTH_REQUIRED') leave();
        else setError(errorMessage(failure));
      },
    );
    return () => abort.abort();
  }, [key, attempt, leave]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  /** Shows what the server has just confirmed about a place. */
  const changePoint = useCallback(
    (id: string, change: Partial<CatalogPoint>) => {
      pointChanges.current += 1;
      setSaved((current) => {
        if (!current) return current;
        const points = current.catalog.points.map((point) => (point.id === id ? { ...point, ...change } : point));
        const next = { ...current, catalog: { ...current.catalog, points } };
        void writeLocal(key, next);
        return next;
      });
    },
    [key],
  );
  const catalog: ScanCatalog | undefined = useMemo(() => saved && applyMoves(saved.catalog, saved.readAt, moves), [saved, moves]);
  return { catalog, error, refresh, changePoint };
}

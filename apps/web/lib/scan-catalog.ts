'use client';

import { type CatalogInvoice, type CatalogPoint, type ScanCatalog, scanCatalogSchema } from '@drms/shared';
import { useCallback, useEffect, useState } from 'react';
import { ApiCallError, apiGet, errorMessage } from './api-client';
import { readLocal, writeLocal } from './local-store';
import { useSession } from './session';

export const catalogKey = (userId: string) => `catalog:${userId}`;

/**
 * Customers and open invoices, kept on the phone so that scanning works without a network. The
 * saved copy shows at once; a fresh one replaces it as soon as it arrives.
 */
export function useScanCatalog() {
  const { me, leave } = useSession();
  const key = catalogKey(me.id);
  const [catalog, setCatalog] = useState<ScanCatalog>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    void readLocal(key).then((saved) => {
      const known = scanCatalogSchema.safeParse(saved);
      if (known.success && !abort.signal.aborted) setCatalog((current) => current ?? known.data);
    });
    apiGet('/scan/catalog', scanCatalogSchema, abort.signal).then(
      (fresh) => {
        if (abort.signal.aborted) return;
        setCatalog(fresh);
        setError('');
        void writeLocal(key, fresh);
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
  /** Shows a change before the server has confirmed it. */
  const change = useCallback(
    (next: (catalog: ScanCatalog) => ScanCatalog) =>
      setCatalog((current) => {
        if (!current) return current;
        const changed = next(current);
        void writeLocal(key, changed);
        return changed;
      }),
    [key],
  );
  return { catalog, error, refresh, change };
}

/** The same catalog with these invoices in `trip`, or waiting again when it is null. */
export const placeInvoices = (catalog: ScanCatalog, ids: readonly string[], trip: CatalogInvoice['trip']): ScanCatalog => ({
  ...catalog,
  invoices: catalog.invoices.map((invoice) =>
    ids.includes(invoice.id) ? { ...invoice, trip, status: trip ? ('in_trip' as const) : ('waiting' as const) } : invoice,
  ),
});

export const changePoint = (catalog: ScanCatalog, id: string, change: Partial<CatalogPoint>): ScanCatalog => ({
  ...catalog,
  points: catalog.points.map((point) => (point.id === id ? { ...point, ...change } : point)),
});

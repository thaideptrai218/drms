'use client';

import { type AddInvoicesResult, addInvoicesResultSchema } from '@drms/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiCallError, apiCall, errorMessage } from './api-client';
import { readLocal, writeLocal } from './local-store';
import { useSession } from './session';

export interface PendingAdd {
  id: string;
  code: string;
  /** The trip it was seen in, null when it was waiting. */
  from: string | null;
}

/** Trying again will not help with these. */
const FINAL = new Set(['FORBIDDEN', 'NOT_FOUND', 'INVALID_TRANSITION', 'VALIDATION_FAILED', 'DUPLICATE']);
const RETRY_MS = 8_000;
const BATCH = 200;

interface Handlers {
  onSent: (result: AddInvoicesResult) => void;
  /** The server refused them all; the message says why. */
  onRefused: (message: string) => void;
}

/**
 * Sends invoices to a trip in the order they were added. Without a network they wait on the phone,
 * also when the page is closed, and go out once the trip or its scanner is open again.
 */
export function usePendingAdds(tripId: string, handlers: Handlers) {
  const { me, leave } = useSession();
  const key = `pending:${me.id}:${tripId}`;
  const queue = useRef<PendingAdd[]>([]);
  const sending = useRef(false);
  const latest = useRef(handlers);
  const [waiting, setWaiting] = useState<PendingAdd[]>([]);

  useEffect(() => {
    latest.current = handlers;
  });

  const save = useCallback(
    (next: PendingAdd[]) => {
      queue.current = next;
      setWaiting(next);
      return writeLocal(key, next);
    },
    [key],
  );

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (queue.current.length) {
        const batch = queue.current.slice(0, BATCH);
        const body = { items: batch.map(({ id, from }) => ({ id, from })) };
        const result = await apiCall(`/trips/${tripId}/invoices`, addInvoicesResultSchema, { method: 'POST', body });
        void save(queue.current.slice(batch.length));
        latest.current.onSent(result);
      }
    } catch (error) {
      const code = error instanceof ApiCallError ? error.code : undefined;
      if (code === 'AUTH_REQUIRED') leave();
      else if (code && FINAL.has(code)) {
        void save([]);
        latest.current.onRefused(errorMessage(error));
      }
    } finally {
      sending.current = false;
    }
  }, [tripId, save, leave]);

  useEffect(() => {
    let gone = false;
    void readLocal<PendingAdd[]>(key).then((saved) => {
      if (gone || !saved?.length) return;
      void save([...saved, ...queue.current.filter(({ id }) => !saved.some((old) => old.id === id))]);
      void flush();
    });
    const online = () => void flush();
    window.addEventListener('online', online);
    const timer = setInterval(online, RETRY_MS);
    return () => {
      gone = true;
      window.removeEventListener('online', online);
      clearInterval(timer);
    };
  }, [key, save, flush]);

  const add = useCallback(
    (items: PendingAdd[]) => {
      void save([...queue.current.filter(({ id }) => !items.some((item) => item.id === id)), ...items]);
      void flush();
    },
    [save, flush],
  );
  /** Takes back what has not been sent. False when it is too late and the server has to be asked. */
  const takeBack = useCallback(
    (ids: readonly string[]) => {
      if (sending.current || !ids.every((id) => queue.current.some((item) => item.id === id))) return false;
      void save(queue.current.filter(({ id }) => !ids.includes(id)));
      return true;
    },
    [save],
  );
  return { waiting, add, takeBack };
}

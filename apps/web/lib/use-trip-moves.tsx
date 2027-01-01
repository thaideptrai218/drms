'use client';

import { addInvoicesResultSchema } from '@drms/shared';
import { createContext, type ReactNode, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { ApiCallError, apiCall, apiSend, errorMessage } from './api-client';
import { readLocal, writeLocal } from './local-store';
import { useSession } from './session';
import { type MovesState, TripMoves } from './trip-moves';

/** Trying again will not help with these. */
const FINAL = new Set(['FORBIDDEN', 'NOT_FOUND', 'INVALID_TRANSITION', 'VALIDATION_FAILED', 'DUPLICATE']);
const RETRY_MS = 8_000;

const MovesContext = createContext<TripMoves | null>(null);

/** Keeps sending what was moved in and out of trips, whichever screen is open. */
export function TripMovesProvider({ children }: { children: ReactNode }) {
  const { me, leave } = useSession();
  const key = `moves:${me.id}`;
  const [queue] = useState(
    () =>
      new TripMoves({
        send: async (target, items) => {
          if ('to' in target) return apiCall(`/trips/${target.to}/invoices`, addInvoicesResultSchema, { method: 'POST', body: { items } });
          const ids = items.map(({ id }) => id);
          await apiSend('POST', `/trips/${target.outOf}/invoices/remove`, { ids });
          return { added: ids, refused: [] };
        },
        refusal: (error) => {
          const code = error instanceof ApiCallError ? error.code : undefined;
          if (code === 'AUTH_REQUIRED') leave();
          return code && FINAL.has(code) ? errorMessage(error) : null;
        },
        save: (state) => void writeLocal(key, state),
      }),
  );

  useEffect(() => {
    const flush = () => void queue.flush();
    void readLocal<MovesState>(key).then((saved) => {
      queue.restore(saved);
      flush();
    });
    window.addEventListener('online', flush);
    const timer = setInterval(flush, RETRY_MS);
    return () => {
      window.removeEventListener('online', flush);
      clearInterval(timer);
    };
  }, [queue, key]);

  return <MovesContext value={queue}>{children}</MovesContext>;
}

export function useTripMoves() {
  const queue = useContext(MovesContext);
  if (!queue) throw new Error('useTripMoves needs a TripMovesProvider above it.');
  const state = useSyncExternalStore(queue.subscribe, queue.read, queue.read);
  return { queue, state };
}

/** What concerns one trip: what still waits for a network, and what was refused. */
export function useMovesOf(tripId: string) {
  const { queue, state } = useTripMoves();
  const mine = state.moves.filter(({ at }) => at === tripId);
  return {
    queue,
    waiting: mine.filter(({ doneAt }) => !doneAt).length,
    problems: state.problems.filter(({ at }) => at === tripId).map(({ text }) => text),
    /** Changes whenever the server has answered, so that the trip can be read again. */
    answered: mine.filter(({ doneAt }) => doneAt).reduce((latest, { doneAt }) => Math.max(latest, doneAt!), 0) + state.problems.length,
  };
}

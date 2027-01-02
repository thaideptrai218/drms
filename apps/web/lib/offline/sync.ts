import type { DeliveryEvent, DriverTrip, RecordedVerdict } from '@drms/shared';
import type { z } from 'zod';
import type { reorderInputSchema } from '@drms/shared';
import { ApiCallError, errorMessage } from '../api-client';
import { disputeOrder, forgetTrip, keepTrip, readDevice, refuseEvent, settleEvent, settleOrder } from './device';

export interface SyncApi {
  /** Id of whoever is signed in. */
  me: () => Promise<string>;
  send: (tripId: string, event: DeliveryEvent) => Promise<RecordedVerdict>;
  /** Returns the number of the new route. */
  reorder: (tripId: string, input: z.input<typeof reorderInputSchema>) => Promise<number>;
  trip: (tripId: string) => Promise<DriverTrip>;
}

/** `later`: something is still on the phone and worth another try. */
export type SyncResult = 'done' | 'later' | 'signed-out' | 'over';

/** Sending these again will never help. */
const FINAL = new Set(['FORBIDDEN', 'NOT_FOUND', 'INVALID_TRANSITION', 'VALIDATION_FAILED', 'DUPLICATE']);
const codeOf = (error: unknown) => (error instanceof ApiCallError ? error.code : undefined);

/**
 * Sends results one by one in the order they were made, then the order of the stops, then reads the
 * trip again. Stopping anywhere is safe: what the server did not confirm is sent again next time.
 */
export async function syncDevice(userId: string, api: SyncApi, onProgress: () => void): Promise<SyncResult> {
  try {
    // Somebody else may have signed in on this phone. Their name must not get on these results.
    if ((await api.me()) !== userId) return 'signed-out';
    const stuck = await sendEvents(userId, api, onProgress);
    const { held } = await readDevice(userId);
    if (stuck) return 'later';
    if (!held || held.trip.status !== 'running') return 'done';
    const { order, trip } = held;
    if (order && !order.clash) {
      try {
        const routeNo = await api.reorder(trip.id, { routeNo: trip.routeNo, order: order.order, placed: order.placed, source: order.source });
        await settleOrder(userId, order, routeNo);
      } catch (error) {
        if (codeOf(error) !== 'VERSION_CONFLICT') throw error;
        await disputeOrder(userId);
      }
    }
    const fresh = await api.trip(trip.id);
    if (fresh.status === 'running') await keepTrip(userId, fresh);
    else await forgetTrip(userId);
    onProgress();
    if (fresh.status !== 'running') return 'over';
    // Made after the last look, while the trip was being read.
    const now = await readDevice(userId);
    return now.events.some(({ state }) => state === 'waiting') || (now.held?.order && !now.held.order.clash) ? 'later' : 'done';
  } catch (error) {
    return codeOf(error) === 'AUTH_REQUIRED' ? 'signed-out' : 'later';
  }
}

/** Returns whether something has to be tried again. */
async function sendEvents(userId: string, api: SyncApi, onProgress: () => void) {
  const stuck = new Set<string>();
  const done = new Set<number>();
  for (;;) {
    // Read again each time: the driver goes on working while this runs.
    const { events } = await readDevice(userId);
    const next = events.find(({ seq, state, event }) => state === 'waiting' && !done.has(seq) && !stuck.has(event.invoiceId));
    if (!next) return stuck.size > 0;
    done.add(next.seq);
    try {
      await settleEvent(next, await api.send(next.tripId, next.event));
    } catch (error) {
      const code = codeOf(error);
      if (!code || code === 'OFFLINE' || code === 'AUTH_REQUIRED') throw error;
      // One bad result must not hold up the others, only later ones about the same invoice.
      if (FINAL.has(code)) await refuseEvent(next, errorMessage(error));
      else stuck.add(next.event.invoiceId);
    }
    onProgress();
  }
}

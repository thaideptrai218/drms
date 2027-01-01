import { applyEvents, countResults, type DriverStop, isSettled, remainingStops, type Results } from '@drms/shared';
import type { PendingOrder } from './db';
import type { Device } from './device';

/** What the screens show: what the server said, with everything this phone did since on top. */
export function viewOf({ held, events }: Device) {
  if (!held) return null;
  const { trip, order, focus } = held;
  const waiting = events.filter(({ state }) => state === 'waiting');
  const results = applyEvents(
    trip.results,
    waiting.filter(({ tripId }) => tripId === trip.id).map(({ event }) => event),
  );
  const stops = order ? inOrder(trip.stops, order.order) : trip.stops;
  const placed = order ? order.placed : trip.placed;
  const remaining = remainingStops({ stops, placed }, results);
  const focused = focus && remaining.find(({ pointId }) => pointId === focus.pointId);
  return {
    trip,
    stops,
    results,
    remaining,
    finished: stops.filter((stop) => !remaining.includes(stop)),
    /** Where the driver is heading, or stands. */
    current: focused || remaining[0],
    arrived: Boolean(focused && focus?.arrived),
    count: countResults(stops, results),
    numberOf: (stop: DriverStop) => stops.indexOf(stop) + 1,
    waiting: waiting.length,
    clash: order?.clash ?? false,
  };
}
export type DriverView = NonNullable<ReturnType<typeof viewOf>>;

export const openInvoices = (stop: DriverStop, results: Results) => stop.invoices.filter(({ id }) => !isSettled(results[id]));

/** Stops that were added elsewhere since come last. */
function inOrder(stops: readonly DriverStop[], order: readonly string[]) {
  const place = new Map(order.map((id, i) => [id, i]));
  return [...stops].sort((a, b) => (place.get(a.pointId) ?? Infinity) - (place.get(b.pointId) ?? Infinity) || 0);
}

/** A new order for what is left. Finished stops go first, and "again at the end" now has its place. */
export function orderWith({ finished, remaining, results }: DriverView, ids: readonly string[], source: PendingOrder['source'] = 'manual'): PendingOrder {
  const placed = remaining.flatMap(({ invoices }) => invoices.map(({ id }) => results[id])).filter((result) => result?.outcome === 'retry_end');
  return { order: [...finished.map(({ pointId }) => pointId), ...ids], placed: placed.map((result) => result!.eventId), source, clash: false };
}

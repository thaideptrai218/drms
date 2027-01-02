import {
  applyEvents,
  awayFromLeg,
  type Coordinates,
  countResults,
  type DeliveryEvent,
  type DriverStop,
  FAR_OFF_M,
  guessReturn,
  isSettled,
  MAX_ACCURACY_M,
  remainingStops,
  type Results,
} from '@drms/shared';
import type { Nudge, PendingOrder } from './db';
import type { Device } from './device';

const NO_ROADS: Record<string, string> = {};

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
    nudge: held.nudge ?? null,
    roads: held.roads ?? NO_ROADS,
    /** Trips saved by an older version of the app do not know these. */
    ahead: (trip.ahead as typeof trip.ahead | undefined) ?? [],
  };
}
export type DriverView = NonNullable<ReturnType<typeof viewOf>>;

export const openInvoices = (stop: DriverStop, results: Results) => stop.invoices.filter(({ id }) => !isSettled(results[id]));

/** Stops that were added elsewhere since come last. */
export function inOrder(stops: readonly DriverStop[], order: readonly string[]) {
  const place = new Map(order.map((id, i) => [id, i]));
  return [...stops].sort((a, b) => (place.get(a.pointId) ?? Infinity) - (place.get(b.pointId) ?? Infinity) || 0);
}

/** A new order for what is left. Finished stops go first, and "again at the end" now has its place. */
export function orderWith({ finished, remaining, results }: DriverView, ids: readonly string[], source: PendingOrder['source'] = 'manual'): PendingOrder {
  const placed = remaining.flatMap(({ invoices }) => invoices.map(({ id }) => results[id])).filter((result) => result?.outcome === 'retry_end');
  return { order: [...finished.map(({ pointId }) => pointId), ...ids], placed: placed.map((result) => result!.eventId), source, clash: false };
}

export const idsOf = (stops: readonly DriverStop[]) => stops.map(({ pointId }) => pointId);

/** Where the driver was last for certain: the customer finished last, or the warehouse. */
export function lastPlace({ finished, results, trip }: Pick<DriverView, 'finished' | 'results' | 'trip'>) {
  let last = { name: '', location: trip.depot.location, at: '' };
  for (const { name, location, invoices } of finished) {
    for (const { id } of invoices) {
      const result = results[id];
      // Nobody has to go there to postpone something.
      if (result && result.outcome !== 'postponed' && result.at > last.at) last = { name, location, at: result.at };
    }
  }
  return last;
}

/** A road belongs to two places, so it stays known when the order around it changes. */
const legKey = (from: Coordinates, to: Coordinates) => `${from.lat},${from.lng} ${to.lat},${to.lng}`;
export const roadsAlong = (path: readonly Coordinates[], lines: readonly string[]) => Object.fromEntries(lines.map((line, i) => [legKey(path[i]!, path[i + 1]!), line]));

/**
 * The rest of the way, from the customer finished last to the warehouse: the road to the stop in
 * hand, the known ones after it, and the shortest piece that holds every missing one.
 */
export function roadAhead(view: Pick<DriverView, 'finished' | 'results' | 'trip' | 'remaining' | 'current' | 'roads'>) {
  const { remaining, current, trip, roads } = view;
  const stops = [...remaining.filter((stop) => stop === current), ...remaining.filter((stop) => stop !== current)];
  const path = [lastPlace(view).location, ...stops.map(({ location }) => location), trip.depot.location];
  const lines = path.slice(1).map((to, i) => roads[legKey(path[i]!, to)]);
  const first = lines.indexOf(undefined);
  const last = lines.lastIndexOf(undefined);
  return {
    now: lines[0],
    later: lines.slice(1).filter((line) => line !== undefined),
    missing: first < 0 ? null : { path: path.slice(first, last + 2), from: path[first]!, order: idsOf(stops.slice(first, last + 1)), home: last === remaining.length },
  };
}

/** Minutes until back at the warehouse. Only ever shown as "khoảng". */
export const minutesHome = (view: DriverView) => guessReturn(lastPlace(view).location, view.remaining, view.trip.depot.location).minutes;

/** These stay until the driver answers, whatever is delivered meanwhile. */
const LASTING: readonly (Nudge | null)[] = ['added', 'sketch'];

/** Whether the rest of the way should be worked out again after these results. Following the order never asks. */
export function nudgeAfter({ remaining, nudge }: DriverView, events: readonly Pick<DeliveryEvent, 'invoiceId' | 'outcome' | 'gps'>[]): Nudge | null {
  const first = events[0];
  const kept = LASTING.includes(nudge) ? nudge : null;
  const at = remaining.findIndex(({ invoices }) => invoices.some(({ id }) => id === first?.invoiceId));
  const stop = remaining[at];
  if (!first || !stop || first.outcome === 'pending') return kept;
  const rest = remaining.filter((each) => each !== stop);
  if (rest.length < 2) return kept;
  if (first.outcome === 'postponed') return 'left';
  if (at > 0) return 'order';
  if (first.outcome === 'retry_end') return 'again';
  const { gps } = first;
  if (gps && gps.accuracyM <= MAX_ACCURACY_M && awayFromLeg(gps, stop.location, rest[0]!.location) > FAR_OFF_M) return 'away';
  return kept;
}

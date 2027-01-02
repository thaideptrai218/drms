import { z } from 'zod';
import { type Coordinates, coordinatesSchema } from './coordinates.ts';
import { distanceM } from './maps-url.ts';

/** More stops than this do not fit in a day, nor in one request to the road service. */
export const MAX_STOPS = 30;
/** Unloading, counting and signing at one customer. */
export const STOP_MINUTES = 7;

/** Roads wind: a drive is roughly this much longer than the straight line. */
const ROAD_FACTOR = 1.35;
const GUESS_KMH = 32;

/** A guess for orders that were not priced yet. Always shown as "khoảng". */
export const guessKm = (path: readonly Coordinates[]) =>
  path.slice(1).reduce((total, point, i) => total + distanceM(path[i]!, point), 0) * (ROAD_FACTOR / 1_000);
export const guessMinutes = (km: number) => (km / GUESS_KMH) * 60;

/** How much a single stop adds to the drive, in guessed minutes, for each stop of the order. */
export function extraMinutes(depot: Coordinates, stops: readonly Coordinates[]) {
  return stops.map((stop, i) => {
    const before = stops[i - 1] ?? depot;
    const after = stops[i + 1] ?? depot;
    return Math.max(0, guessMinutes(guessKm([before, stop, after]) - guessKm([before, after])));
  });
}
/** A stop that costs this much more is worth asking about before leaving. */
export const FAR_MINUTES = 25;

/** Nearest neighbour improved by 2-opt. Only splits long trips, so it does not have to be perfect. */
export function sketchOrder(start: Coordinates, points: readonly Coordinates[], end: Coordinates): number[] {
  const left = points.map((_, i) => i);
  const order: number[] = [];
  let here = start;
  while (left.length) {
    const next = left.reduce((best, i) => (distanceM(here, points[i]!) < distanceM(here, points[best]!) ? i : best));
    order.push(next);
    left.splice(left.indexOf(next), 1);
    here = points[next]!;
  }
  const at = (i: number) => (i < 0 ? start : i >= order.length ? end : points[order[i]!]!);
  for (let round = 0, better = true; better && round < 50; round += 1) {
    better = false;
    for (let i = 0; i < order.length - 1; i += 1) {
      for (let j = i + 1; j < order.length; j += 1) {
        const now = distanceM(at(i - 1), at(i)) + distanceM(at(j), at(j + 1));
        const turned = distanceM(at(i - 1), at(j)) + distanceM(at(i), at(j + 1));
        if (turned < now - 1) {
          order.splice(i, j - i + 1, ...order.slice(i, j + 1).reverse());
          better = true;
        }
      }
    }
  }
  return order;
}

export const moveStop = <T>(order: readonly T[], from: number, to: number): T[] => {
  const next = [...order];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};
export const sameOrder = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((item, i) => item === b[i]);

export const ROUTE_WAYS = ['best', 'measure', 'regions'] as const;

export const computeRouteInputSchema = z.object({
  /**
   * `best`: the fastest order. `measure`: this very order. `regions`: one region after the other, in
   * the order in which they first appear.
   */
  way: z.enum(ROUTE_WAYS),
  /** Every stop of the trip once. */
  order: z.array(z.uuid()).min(1).max(300),
  /** How many stops at the front stay where they are. Only for `best`. */
  keepFirst: z.int().min(0).default(0),
  /** The last stop stays last. Only for `best`. */
  keepLast: z.boolean().default(false),
  /** Also price the order that was sent and keep it when it is the faster one. Only for `best`. */
  compare: z.boolean().default(false),
});
export type ComputeRouteInput = z.infer<typeof computeRouteInputSchema>;

/** One drive between two stops. The first starts at the warehouse and the last ends there. */
export const routeLegSchema = z.object({ km: z.number(), minutes: z.number(), line: z.string() });
export type RouteLeg = z.infer<typeof routeLegSchema>;

/** Shown on the screen and never stored. */
export const computedRouteSchema = z.object({
  order: z.array(z.uuid()),
  legs: z.array(routeLegSchema),
  km: z.number(),
  minutes: z.number(),
  /** Length of the order that was sent, when it was compared. */
  sentKm: z.number().nullable(),
});
export type ComputedRoute = z.infer<typeof computedRouteSchema>;

export const saveRouteInputSchema = z.object({
  version: z.int(),
  order: z.array(z.uuid()).min(1).max(300),
  /** `manual` when the road service was not asked about this order. `google` stands for any such service: phones keep sending it. */
  source: z.enum(['google', 'manual']),
});

/** The order a trip will be driven in. Always names every stop it has now, new ones last. */
export const tripRouteSchema = z.object({
  order: z.array(z.uuid()),
  source: z.enum(['google', 'manual']),
  /** Invoices or places changed since, so it has to be worked out again. */
  stale: z.boolean(),
});
export type TripRoute = z.infer<typeof tripRouteSchema>;

export const tripDepotSchema = z.object({ name: z.string(), location: coordinatesSchema.nullable() });

/** The compact way in which road services write a line on the map. */
export function encodeLine(points: readonly Coordinates[]): string {
  let text = '';
  const add = (change: number) => {
    let value = change < 0 ? ~(change << 1) : change << 1;
    for (; value >= 32; value >>= 5) text += String.fromCharCode(((value & 31) | 32) + 63);
    text += String.fromCharCode(value + 63);
  };
  let [lat, lng] = [0, 0];
  for (const point of points) {
    const next = [Math.round(point.lat * 1e5), Math.round(point.lng * 1e5)] as const;
    add(next[0] - lat);
    add(next[1] - lng);
    [lat, lng] = next;
  }
  return text;
}

/** Reads what `encodeLine` writes. */
export function decodeLine(text: string): Coordinates[] {
  const points: Coordinates[] = [];
  let at = 0;
  const next = () => {
    let value = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = text.charCodeAt(at++) - 63;
      value |= (byte & 31) << shift;
      shift += 5;
    } while (byte >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  let lat = 0;
  let lng = 0;
  while (at < text.length) {
    lat += next();
    lng += next();
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

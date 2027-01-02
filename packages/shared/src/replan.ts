import { z } from 'zod';
import { type Coordinates, coordinatesSchema } from './coordinates.ts';
import { distanceM } from './maps-url.ts';
import { guessKm, guessMinutes, routeLegSchema, sketchOrder, STOP_MINUTES } from './route-plan.ts';

/** Saving less than this is not worth changing an order the driver knows. */
export const WORTH_MINUTES = 5;
/** Worse than this, a phone may well be in the next village. */
export const MAX_ACCURACY_M = 500;
/** Further than this from the way to the next stop, the plan no longer fits. */
export const FAR_OFF_M = 5_000;
/** The road service is asked at most this often about one trip. */
export const REPLAN_PAUSE_MS = 60_000;

const ids = z.array(z.uuid()).max(300);

/** Shown on the screen and never stored, like every figure of the road service. */
export const pricedOrderSchema = z.object({ order: z.array(z.uuid()), legs: z.array(routeLegSchema), km: z.number(), minutes: z.number() });
export type PricedOrder = z.infer<typeof pricedOrderSchema>;

export const replanInputSchema = z.object({
  /** Where the driver is. */
  from: coordinatesSchema,
  /** What is left, in the order it would be driven now. */
  order: ids.min(1),
  /** Of these, the ones to leave for another day. */
  skip: ids.default([]),
  /** The first stop stays first. */
  keepFirst: z.boolean().default(false),
});
export type ReplanInput = z.input<typeof replanInputSchema>;

/** `now`: everything in the order that was sent. `next`: the best order of what stays. Both end at the warehouse. */
export const replanSchema = z.object({ now: pricedOrderSchema, next: pricedOrderSchema });
export type Replan = z.infer<typeof replanSchema>;

export const returnInputSchema = z.object({
  from: coordinatesSchema,
  order: ids.min(1),
  /** Time left until the driver wants to be back, stops included. */
  minutes: z.int().min(1).max(24 * 60),
});

export const returnPlanSchema = z.object({
  /** Stops to leave for another day, so that the rest is done in time. */
  leave: z.array(z.uuid()),
  /** Time until back, stops included. */
  minutes: z.number(),
  /** False when even going home at once takes too long. */
  fits: z.boolean(),
  /** The road service's figures for what stays; null when it is a guess. */
  next: pricedOrderSchema.nullable(),
});
export type ReturnPlan = z.infer<typeof returnPlanSchema>;

/** A piece of the way as it is driven: from a place, past these stops, and home after them or not. */
export const roadsInputSchema = z
  .object({ from: coordinatesSchema, order: ids, home: z.boolean() })
  .refine(({ order, home }) => order.length > 0 || home, { message: 'There is nowhere to go.' });
/** The road of every leg, in the compact form of `encodeLine`. */
export const roadsSchema = z.object({ lines: z.array(z.string()) });

interface Place {
  location: Coordinates;
}
const path = (from: Coordinates, stops: readonly Place[], end: Coordinates) => [from, ...stops.map(({ location }) => location), end];

/** Driving and stopping until back at the warehouse, guessed from straight lines. */
export function guessReturn(from: Coordinates, stops: readonly Place[], depot: Coordinates, scale = 1) {
  const km = guessKm(path(from, stops, depot));
  return { km, minutes: guessMinutes(km) * scale + stops.length * STOP_MINUTES };
}

/** An order without a network. Always shown as "tạm tính". */
export function sketchFrom<T extends Place>(from: Coordinates, stops: readonly T[], depot: Coordinates, keepFirst = false): T[] {
  const head = keepFirst ? stops.slice(0, 1) : [];
  const rest = stops.slice(head.length);
  const start = head[0]?.location ?? from;
  const order = sketchOrder(start, rest.map(({ location }) => location), depot);
  return [...head, ...order.map((i) => rest[i]!)];
}

/**
 * Leaves out the stop that costs the most time, again and again, until the rest fits. `scale` says
 * how much slower the roads were than the guess the last time the road service was asked.
 */
export function chooseToLeave<T extends Place>(from: Coordinates, stops: readonly T[], depot: Coordinates, budget: number, scale = 1) {
  let stay = [...stops];
  const leave: T[] = [];
  while (stay.length && guessReturn(from, stay, depot, scale).minutes > budget) {
    const shortest = stay
      .map((stop) => ({ stop, minutes: guessReturn(from, stay.filter((each) => each !== stop), depot, scale).minutes }))
      .reduce((best, each) => (each.minutes < best.minutes ? each : best));
    leave.push(shortest.stop);
    stay = stay.filter((each) => each !== shortest.stop);
  }
  return { stay, leave };
}

/** Distance to the straight way between two places. */
export function awayFromLeg(place: Coordinates, from: Coordinates, to: Coordinates) {
  // Flat is exact enough for a few kilometres.
  const narrow = Math.cos((place.lat * Math.PI) / 180);
  const [ax, ay, bx, by] = [(from.lng - place.lng) * narrow, from.lat - place.lat, (to.lng - place.lng) * narrow, to.lat - place.lat];
  const long = (bx - ax) ** 2 + (by - ay) ** 2;
  const along = long ? Math.min(1, Math.max(0, -(ax * (bx - ax) + ay * (by - ay)) / long)) : 0;
  return distanceM(place, { lat: from.lat + (to.lat - from.lat) * along, lng: from.lng + (to.lng - from.lng) * along });
}

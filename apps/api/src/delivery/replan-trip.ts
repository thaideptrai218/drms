import { chooseToLeave, type Coordinates, guessReturn, type PricedOrder, type Replan, type ReturnPlan, STOP_MINUTES } from '@drms/shared';
import type { z } from 'zod';
import type { replanInputSchema, returnInputSchema, roadsInputSchema } from '@drms/shared';
import { type Actor, withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { ApiError } from '../http/api-error.ts';
import { fastest, kmOf, measureAll, minutesOf, type Part, type PlanStop } from '../routing/plan-route.ts';
import { NoRouteError, type RoutingProvider } from '../routing/routing-provider.ts';
import { findTrip } from '../trips/trip-access.ts';
import { latestVersion } from '../trips/trip-route.ts';

/** Requests to the road service that finding out how to be back in time may cost. */
const MAX_REQUESTS = 4;

const priced = (part: Part): PricedOrder => ({ order: part.stops.map(({ id }) => id), legs: part.legs, km: kmOf(part), minutes: minutesOf(part) });
const withStops = (part: Part) => minutesOf(part) + part.stops.length * STOP_MINUTES;

/** The stops as they were when the trip left, in the order that was sent. */
async function readPlaces(db: Db, actor: Actor, tripId: string, order: readonly string[], statuses = ['running']) {
  return withActor(db, actor, async (tx) => {
    const { trip, holder } = await findTrip(tx, actor, tripId);
    if (trip.assigneeId !== actor.id) throw new ApiError('FORBIDDEN', `Chuyến này của ${holder}. Chỉ ${holder} tính lại đường được.`);
    if (!statuses.includes(trip.status)) throw new ApiError('INVALID_TRANSITION', 'Chuyến này không còn đang đi.');
    const { depot, stops } = (await latestVersion(tx, tripId))!.snapshot;
    const known = new Map(stops.map(({ pointId, name, region, location }): [string, PlanStop] => [pointId, { id: pointId, name, region, location }]));
    if (new Set(order).size !== order.length || !order.every((id) => known.has(id))) {
      throw new ApiError('VERSION_CONFLICT', 'Chuyến vừa có thay đổi. Đợi app tải lại rồi tính.');
    }
    return { depot: depot.location, stops: order.map((id) => known.get(id)!) };
  });
}

/** Turns what may go wrong with the road service into words for the driver. */
async function asking<T>(routing: RoutingProvider | undefined, work: (provider: RoutingProvider) => Promise<T>) {
  if (!routing) throw new ApiError('PROVIDER_UNAVAILABLE', 'Máy chủ chưa có key tính đường nên chưa tính theo đường thật được.');
  try {
    return await work(routing);
  } catch (error) {
    if (!(error instanceof NoRouteError)) throw error;
    throw new ApiError('ROUTE_UNREACHABLE', 'Không tìm được đường từ chỗ này. Cứ đi theo thứ tự hiện tại.');
  }
}

/** Two requests, or more when the stops left do not fit in one. */
export async function replanTrip(db: Db, actor: Actor, routing: RoutingProvider | undefined, tripId: string, input: z.output<typeof replanInputSchema>): Promise<Replan> {
  const { depot, stops } = await readPlaces(db, actor, tripId, input.order);
  const { from, keepFirst } = input;
  return asking(routing, async (provider) => {
    const now: Part = { stops, legs: await measureAll(provider, [from, ...stops.map(({ location }) => location), depot]) };
    const skip = new Set(input.skip);
    const stay = stops.filter(({ id }) => !skip.has(id));
    const head = keepFirst && !skip.size ? stay.slice(0, 1) : [];
    const rest = stay.slice(head.length);
    // Nothing to put in order.
    if (!skip.size && rest.length < 2) return { now: priced(now), next: priced(now) };
    const part = await fastest(provider, head[0]?.location ?? from, rest, depot);
    // The way to the first stop is the same as before, so it was measured already.
    const next: Part = { stops: [...head, ...part.stops], legs: [...now.legs.slice(0, head.length), ...part.legs] };
    return { now: priced(now), next: priced(!skip.size && minutesOf(now) <= minutesOf(next) ? now : next) };
  });
}

/** The roads of an order as it is, for the driver's map. Also before leaving, while there is a network. */
export async function roadsOf(db: Db, actor: Actor, routing: RoutingProvider | undefined, tripId: string, { from, order, home }: z.output<typeof roadsInputSchema>) {
  const { depot, stops } = await readPlaces(db, actor, tripId, order, ['ready', 'running']);
  const legs = await asking(routing, (provider) => measureAll(provider, [from, ...stops.map(({ location }) => location), ...(home ? [depot] : [])]));
  return { lines: legs.map(({ line }) => line) };
}

/** Requests that `fastest` makes. */
const costOf = ({ maxPoints }: RoutingProvider, stops: readonly PlanStop[]) => (stops.length > maxPoints ? 2 : 1);

/**
 * What to leave for another day to be back in time. Straight lines choose the stops and the road
 * service checks the choice; what it learns about the roads makes the next choice better.
 */
export async function planReturn(
  db: Db,
  actor: Actor,
  routing: RoutingProvider | undefined,
  tripId: string,
  { from, order, minutes: budget }: z.output<typeof returnInputSchema>,
): Promise<ReturnPlan> {
  const { depot, stops } = await readPlaces(db, actor, tripId, order);
  return asking(routing, async (provider) => {
    let part = await fastest(provider, from, stops, depot);
    let spent = costOf(provider, stops);
    if (withStops(part) <= budget) return { leave: [], minutes: withStops(part), fits: true, next: priced(part) };
    const planned = part.stops;
    let scale = bend(from, part, depot);
    for (;;) {
      const { stay, leave } = chooseToLeave(from, planned, depot, budget, scale);
      const ids = leave.map(({ id }) => id);
      if (spent + costOf(provider, stay) > MAX_REQUESTS) return { leave: ids, ...guess(from, stay, depot, scale, budget), next: null };
      part = await fastest(provider, from, stay, depot);
      spent += costOf(provider, stay);
      const minutes = withStops(part);
      if (minutes <= budget || !stay.length) return { leave: ids, minutes, fits: minutes <= budget, next: priced(part) };
      // At least a little slower each time, or the same choice would come out again.
      scale = Math.max(scale * 1.1, bend(from, part, depot));
    }
  });
}

/** How much slower the roads are than the guess for the same stops. */
function bend(from: Coordinates, part: Part, depot: Coordinates) {
  const guessed = guessReturn(from, part.stops, depot).minutes - part.stops.length * STOP_MINUTES;
  return guessed > 0 ? Math.max(0.5, minutesOf(part) / guessed) : 1;
}

function guess(from: Coordinates, stay: PlanStop[], depot: Coordinates, scale: number, budget: number) {
  const { minutes } = guessReturn(from, stay, depot, scale);
  return { minutes, fits: minutes <= budget };
}

import { type ComputedRoute, type ComputeRouteInput, type Coordinates, distanceM, type RouteLeg, sketchOrder } from '@drms/shared';
import { NoRouteError, type RoutingProvider } from './routing-provider.ts';

export interface PlanStop {
  id: string;
  name: string;
  region: string;
  location: Coordinates;
}

export interface Part {
  stops: PlanStop[];
  legs: RouteLeg[];
  sentKm?: number;
}

const places = (stops: readonly PlanStop[]) => stops.map(({ location }) => location);

/** The fastest order between two places. Long lists are cut in half at a stop in the middle. */
export async function fastest(provider: RoutingProvider, start: Coordinates, stops: PlanStop[], end: Coordinates): Promise<Part> {
  if (stops.length < 2) return { stops, legs: await provider.measure([start, ...places(stops), end]) };
  if (stops.length <= provider.maxPoints) {
    const { sequence, legs } = await provider.order(start, places(stops), end);
    return { stops: sequence.map((i) => stops[i]!), legs };
  }
  const sketch = sketchOrder(start, places(stops), end).map((i) => stops[i]!);
  const middle = Math.floor(sketch.length / 2);
  const turn = sketch[middle]!;
  const there = await fastest(provider, start, sketch.slice(0, middle), turn.location);
  const back = await fastest(provider, turn.location, sketch.slice(middle + 1), end);
  return { stops: [...there.stops, turn, ...back.stops], legs: [...there.legs, ...back.legs] };
}

/** Prices a path of any length. */
export async function measureAll(provider: RoutingProvider, path: Coordinates[]): Promise<RouteLeg[]> {
  const legs: RouteLeg[] = [];
  for (let from = 0; from < path.length - 1; from += provider.maxPoints + 1) legs.push(...(await provider.measure(path.slice(from, from + provider.maxPoints + 2))));
  return legs;
}

/** Finishes one region before the next, leaving each where the next one is nearest. */
async function byRegion(provider: RoutingProvider, depot: Coordinates, stops: PlanStop[]): Promise<Part> {
  const groups = [...new Set(stops.map(({ region }) => region))].map((region) => stops.filter((stop) => stop.region === region));
  const result: Part = { stops: [], legs: [] };
  let start = depot;
  let entry: PlanStop | undefined;
  for (const [i, group] of groups.entries()) {
    const rest = group.filter((stop) => stop !== entry);
    const near = (stop: PlanStop) => Math.min(...group.map(({ location }) => distanceM(location, stop.location)));
    const next = groups[i + 1]?.reduce((best, stop) => (near(stop) < near(best) ? stop : best));
    const part = await fastest(provider, start, rest, next?.location ?? depot);
    result.stops.push(...part.stops, ...(next ? [next] : []));
    result.legs.push(...part.legs);
    entry = next;
    start = next?.location ?? depot;
  }
  return result;
}

export const minutesOf = ({ legs }: Part) => legs.reduce((total, { minutes }) => total + minutes, 0);
export const kmOf = ({ legs }: Part) => legs.reduce((total, { km }) => total + km, 0);

async function best(provider: RoutingProvider, depot: Coordinates, stops: PlanStop[], { keepFirst, keepLast, compare }: ComputeRouteInput): Promise<Part> {
  const fixed = Math.min(keepFirst, stops.length);
  const head = stops.slice(0, fixed);
  const tail = keepLast && stops.length > fixed ? stops.slice(-1) : [];
  const free = stops.slice(fixed, stops.length - tail.length);
  const from = head.at(-1)?.location ?? depot;
  const to = tail[0]?.location ?? depot;
  const middle = await fastest(provider, from, free, to);
  const found: Part = {
    stops: [...head, ...middle.stops, ...tail],
    legs: [
      ...(head.length ? await measureAll(provider, [depot, ...places(head)]) : []),
      ...middle.legs,
      ...(tail.length ? await measureAll(provider, [to, depot]) : []),
    ],
  };
  if (!compare) return found;
  const sent: Part = { stops, legs: await measureAll(provider, [depot, ...places(stops), depot]) };
  return { ...(minutesOf(sent) < minutesOf(found) ? sent : found), sentKm: kmOf(sent) };
}

/** Halves the list until the stop without a road is left. Costs about five requests, and is rare. */
async function findUnreachable(provider: RoutingProvider, depot: Coordinates, stops: PlanStop[]): Promise<PlanStop | undefined> {
  let suspects = stops;
  while (suspects.length > 1) {
    const half = suspects.slice(0, Math.ceil(suspects.length / 2));
    const fine = await measureAll(provider, [depot, ...places(half), depot]).then(
      () => true,
      (error: unknown) => {
        if (error instanceof NoRouteError) return false;
        throw error;
      },
    );
    suspects = fine ? suspects.slice(half.length) : half;
  }
  return suspects[0];
}

export class UnreachableStopError extends Error {
  constructor(readonly stop: PlanStop | undefined) {
    super();
  }
}

/** Works out a closed tour: warehouse, every stop once, warehouse. */
export async function planRoute(provider: RoutingProvider, depot: Coordinates, stops: PlanStop[], input: ComputeRouteInput): Promise<ComputedRoute> {
  try {
    const part: Part =
      input.way === 'measure'
        ? { stops, legs: await measureAll(provider, [depot, ...places(stops), depot]) }
        : input.way === 'regions'
          ? await byRegion(provider, depot, stops)
          : await best(provider, depot, stops, input);
    return {
      order: part.stops.map(({ id }) => id),
      legs: part.legs,
      km: kmOf(part),
      minutes: minutesOf(part),
      sentKm: part.sentKm ?? null,
    };
  } catch (error) {
    if (!(error instanceof NoRouteError)) throw error;
    throw new UnreachableStopError(await findUnreachable(provider, depot, stops));
  }
}

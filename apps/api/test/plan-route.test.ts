import { type ComputeRouteInput, type Coordinates, distanceM, sketchOrder } from '@drms/shared';
import { describe, expect, it } from 'vitest';
import { type PlanStop, planRoute, UnreachableStopError } from '../src/routing/plan-route.ts';
import { NoRouteError, type RoutingProvider } from '../src/routing/routing-provider.ts';

const depot = { lat: 20.82, lng: 105.34 };
const SEA = { lat: 18, lng: 110 };
const MAX_POINTS = 25;

/** Roads as straight lines, with the limits of the real service. */
function straightRoads() {
  const calls: number[] = [];
  const drive = (path: Coordinates[]) => {
    calls.push(path.length - 2);
    if (path.length - 2 > MAX_POINTS) throw new Error('too many points');
    if (path.some(({ lat }) => lat === SEA.lat)) throw new NoRouteError();
    return path.slice(1).map((point, i) => ({ km: distanceM(path[i]!, point) / 1_000, minutes: distanceM(path[i]!, point) / 500, line: '' }));
  };
  const provider: RoutingProvider = {
    maxPoints: MAX_POINTS,
    order: async (start, points, end) => {
      const sequence = sketchOrder(start, points, end);
      return { sequence, legs: drive([start, ...sequence.map((i) => points[i]!), end]) };
    },
    measure: async (path) => drive(path),
  };
  return { provider, calls };
}

const stopsOf = (count: number): PlanStop[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `s${i}`,
    name: `Khách ${i}`,
    region: i % 3 ? 'Tân Lạc' : 'Trong TP',
    location: { lat: 20.5 + ((i * 37) % 30) / 60, lng: 105.1 + ((i * 17) % 30) / 60 },
  }));
const input = (change: Partial<ComputeRouteInput> = {}): ComputeRouteInput => ({ way: 'best', order: [], keepFirst: 0, keepLast: false, compare: false, ...change });

describe('planRoute', () => {
  it.each([1, 2, 25, 26, 30])('visits each of %i stops once and returns to the warehouse', async (count) => {
    for (const way of ['best', 'measure', 'regions'] as const) {
      const { provider } = straightRoads();
      const stops = stopsOf(count);
      const route = await planRoute(provider, depot, stops, input({ way }));
      expect([...route.order].sort()).toEqual(stops.map(({ id }) => id).sort());
      expect(route.legs).toHaveLength(count + 1);
      const path = [depot, ...route.order.map((id) => stops.find((stop) => stop.id === id)!.location), depot];
      // Each drive belongs to the two places next to it.
      route.legs.forEach((leg, i) => expect(leg.km).toBeCloseTo(distanceM(path[i]!, path[i + 1]!) / 1_000));
      expect(route.km).toBeCloseTo(route.legs.reduce((sum, leg) => sum + leg.km, 0));
    }
  });

  it('asks once for up to 25 stops and twice for more', async () => {
    const few = straightRoads();
    await planRoute(few.provider, depot, stopsOf(25), input());
    expect(few.calls).toHaveLength(1);
    const many = straightRoads();
    await planRoute(many.provider, depot, stopsOf(30), input());
    expect(many.calls).toHaveLength(2);
  });

  it('keeps the order that was sent when it is faster', async () => {
    const { provider } = straightRoads();
    const silly: RoutingProvider = { ...provider, order: async (start, points, end) => ({ sequence: points.map((_, i) => i).reverse(), legs: await provider.measure([start, ...points, end]).then((legs) => legs.map((leg) => ({ ...leg, minutes: 999 }))) }) };
    const stops = stopsOf(5);
    expect((await planRoute(silly, depot, stops, input({ compare: true }))).order).toEqual(stops.map(({ id }) => id));
    expect((await planRoute(silly, depot, stops, input())).order).not.toEqual(stops.map(({ id }) => id));
  });

  it('leaves the first and the last stop where they are', async () => {
    const { provider } = straightRoads();
    const { order, legs } = await planRoute(provider, depot, stopsOf(12), input({ keepFirst: 3, keepLast: true }));
    expect(order.slice(0, 3)).toEqual(['s0', 's1', 's2']);
    expect(order.at(-1)).toBe('s11');
    expect(legs).toHaveLength(13);
  });

  it('keeps everything in place when nothing is free', async () => {
    const { provider } = straightRoads();
    const { order, legs } = await planRoute(provider, depot, stopsOf(3), input({ keepFirst: 3, keepLast: true }));
    expect(order).toEqual(['s0', 's1', 's2']);
    expect(legs).toHaveLength(4);
  });

  it('finishes one region before the next', async () => {
    const { provider } = straightRoads();
    const stops = stopsOf(12);
    const { order } = await planRoute(provider, depot, stops, input({ way: 'regions' }));
    const regions = order.map((id) => stops.find((stop) => stop.id === id)!.region);
    expect(regions).toEqual([...Array(4).fill('Trong TP'), ...Array(8).fill('Tân Lạc')]);
  });

  it('names the stop that no road leads to', async () => {
    const { provider, calls } = straightRoads();
    const stops = stopsOf(30);
    stops[17] = { ...stops[17]!, name: 'Khách ngoài đảo', location: SEA };
    const failure = await planRoute(provider, depot, stops, input()).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(UnreachableStopError);
    expect((failure as UnreachableStopError).stop?.name).toBe('Khách ngoài đảo');
    expect(calls.length).toBeLessThan(10);
  });
});

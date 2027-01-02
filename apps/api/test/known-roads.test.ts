import type { Coordinates } from '@drms/shared';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { roadLegs } from '../src/db/schema/index.ts';
import { withKnownRoads } from '../src/routing/known-roads.ts';
import { createTestDb } from './test-db.ts';

const at = (n: number): Coordinates => ({ lat: 20 + n / 10, lng: 105 });
const drive = (path: Coordinates[]) => path.slice(1).map((to, i) => ({ km: 1, minutes: 2, line: `${path[i]!.lat}-${to.lat}` }));

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.close());
beforeEach(() => t.db.delete(roadLegs));

function roads() {
  const measure = vi.fn(async (path: Coordinates[]) => drive(path));
  const order = vi.fn(async (start: Coordinates, points: Coordinates[], end: Coordinates) => ({
    sequence: points.map((_, i) => points.length - 1 - i),
    legs: drive([start, ...points.toReversed(), end]),
  }));
  return { measure, order, provider: withKnownRoads(t.db, { maxPoints: 30, measure, order }) };
}

it('asks for a drive once, and later only for the piece that is new', async () => {
  const { provider, measure } = roads();
  const path = [at(0), at(1), at(2), at(0)];
  const answer = await provider.measure(path);
  expect(await provider.measure(path)).toEqual(answer);
  expect(measure).toHaveBeenCalledTimes(1);
  expect(await provider.measure([at(0), at(1), at(3), at(2), at(0)])).toEqual(drive([at(0), at(1), at(3), at(2), at(0)]));
  expect(measure).toHaveBeenLastCalledWith([at(1), at(3), at(2)]);
});

it('remembers the drives of an order that was worked out', async () => {
  const { provider, measure } = roads();
  await provider.order(at(0), [at(1), at(2)], at(0));
  await provider.measure([at(0), at(2), at(1), at(0)]);
  expect(measure).not.toHaveBeenCalled();
});

it('takes a place that is visited twice, and asks again after three months', async () => {
  const { provider, measure } = roads();
  const path = [at(1), at(1), at(1)];
  expect(await provider.measure(path)).toHaveLength(2);
  await t.db.update(roadLegs).set({ foundAt: new Date(Date.now() - 91 * 86_400_000) });
  await provider.measure(path);
  expect(measure).toHaveBeenCalledTimes(2);
});

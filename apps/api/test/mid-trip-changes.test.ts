import { randomUUID } from 'node:crypto';
import { type Coordinates, type DeliveryEvent, distanceM, type DriverTrip, type Outcome, type Replan, type ReturnPlan, sketchOrder, type TripDetail } from '@drms/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { customerLocations, trips, tripVersions, warehouses } from '../src/db/schema/index.ts';
import type { RoutingProvider } from '../src/routing/routing-provider.ts';
import { createImportKit, customer, invoice } from './import-kit.ts';

type Kit = Awaited<ReturnType<typeof createImportKit>>;
let t: Kit;
let driver: Kit['staff'];
let ids: string[];
let points: string[];
let trip: string;
let asked: Coordinates[][] = [];

/** Straight roads at 30 km an hour. */
const drive = (path: Coordinates[]) => {
  asked.push(path);
  return path.slice(1).map((point, i) => ({ km: distanceM(path[i]!, point) / 1_000, minutes: distanceM(path[i]!, point) / 500, line: '' }));
};
const routing: RoutingProvider = {
  maxPoints: 25,
  order: async (start, places, end) => {
    const sequence = sketchOrder(start, places, end);
    return { sequence, legs: drive([start, ...sequence.map((i) => places[i]!), end]) };
  },
  measure: async (path) => drive(path),
};
const DEPOT = { lat: 20.8, lng: 105.3 };
const COUNT = 15;
/** Ten shops close together in the west, then five further and further south. */
const placeOf = (i: number) => (i < 10 ? { lat: 20.6 + i / 200, lng: 105.2 } : { lat: 20.5 - (i - 10) / 10, lng: 105.3 + (i % 2) / 50 });

beforeAll(async () => {
  t = await createImportKit(routing);
  driver = await t.browser('taixe');
});
afterAll(() => t.close());
beforeEach(async () => {
  await t.reset();
  await t.db.insert(warehouses).values({ orgId: t.orgId, code: 'K1', name: 'Kho chính', address: '', ...DEPOT });
  const numbers = Array.from({ length: COUNT }, (_, i) => i);
  await t.run('customers', numbers.map((i) => customer(`KH${i}`)));
  await t.run('invoices', numbers.map((i) => invoice(`HD${i}`, { customerCode: `KH${i}`, name: `Cửa hàng ${i}` })));
  ids = [];
  points = [];
  for (const i of numbers) {
    ids.push((await t.invoiceOf(`HD${i}`))!.id);
    points.push((await t.detailOf(`KH${i}`)).points[0].id as string);
  }
  await t.db.insert(customerLocations).values(points.map((pointId, i) => ({ orgId: t.orgId, pointId, ...placeOf(i), source: 'typed' as const })));
  trip = await newTrip('Chuyến A', '2027-01-03');
  ok(await driver('POST', `/trips/${trip}/invoices`, { items: ids.map((id) => ({ id, from: null })) }));
  ok(await driver('PUT', `/trips/${trip}/route`, { version: (await detail(trip)).version, order: points, source: 'manual' }));
  ok(await driver('POST', `/trips/${trip}/start`, { version: (await detail(trip)).version }));
  asked = [];
});

const ok = <T extends { statusCode: number; body: string }>(response: T) => {
  expect(response.statusCode, response.body).toBeLessThan(300);
  return response;
};
async function newTrip(name: string, date: string) {
  const id = randomUUID();
  ok(await driver('POST', '/trips', { id, name, date, regionIds: [], vehicleId: null }));
  return id;
}
const detail = async (id: string): Promise<TripDetail> => ok(await driver('GET', `/trips/${id}`)).json();
const held = async (): Promise<DriverTrip> => ok(await driver('GET', `/trips/${trip}/drive`)).json();
const event = (i: number, outcome: Outcome, change: Partial<DeliveryEvent> = {}): DeliveryEvent => ({
  ...{ id: randomUUID(), invoiceId: ids[i]!, outcome, reason: null, date: outcome === 'postponed' ? '2027-01-04' : null, replaces: null },
  ...{ at: '2027-01-03T03:00:00.000Z', gps: null, gpsProblem: 'denied', ...change },
});
const send = async (one: DeliveryEvent) => ok(await driver('POST', `/trips/${trip}/events`, one)).json().verdict as string;
const replan = async (body: object) => ok(await driver('POST', `/trips/${trip}/drive/replan`, body)).json() as Replan;
const backBy = async (minutes: number) => ok(await driver('POST', `/trips/${trip}/drive/return`, { from: DEPOT, order: points, minutes })).json() as ReturnPlan;
const statusOf = async (i: number) => (await t.invoiceOf(`HD${i}`))!;

it('gives the roads of a piece of the way, also before the trip leaves, and only to its driver', async () => {
  const roads = (who: Kit['staff'], body: object, id = trip) => who('POST', `/trips/${id}/drive/roads`, body);
  const from = placeOf(0);
  expect(ok(await roads(driver, { from, order: [points[1], points[2]], home: false })).json().lines).toHaveLength(2);
  expect(asked).toEqual([[from, placeOf(1), placeOf(2)]]);
  ok(await roads(driver, { from, order: [], home: true }));
  expect(asked[1]).toEqual([from, DEPOT]);
  expect((await roads(driver, { from, order: [], home: false })).statusCode).toBe(400);
  expect((await roads(t.staff, { from, order: points, home: true })).statusCode).toBe(403);
  await t.db.update(trips).set({ status: 'ready' }).where(eq(trips.id, trip));
  ok(await roads(driver, { from, order: points, home: true }));
  await t.db.update(trips).set({ status: 'done' }).where(eq(trips.id, trip));
  expect((await roads(driver, { from, order: points, home: true })).statusCode).toBe(409);
  expect(asked).toHaveLength(3);
});

it('works out the rest from where the driver stands, and leaves finished stops alone', async () => {
  for (let i = 0; i < 10; i += 1) await send(event(i, 'delivered'));
  const from = { lat: 20.64, lng: 105.21 };
  // Sent in a bad order on purpose.
  const left = [13, 10, 14, 11, 12].map((i) => points[i]!);
  const { now, next } = await replan({ from, order: left });
  expect(asked).toHaveLength(2);
  for (const path of asked) expect([path[0], path.at(-1)]).toEqual([from, DEPOT]);
  expect(now.order).toEqual(left);
  expect([...next.order].sort()).toEqual([...left].sort());
  expect(next.minutes).toBeLessThan(now.minutes);
  expect(next.legs).toHaveLength(6);
  // Looking changes nothing.
  expect(await t.db.$count(tripVersions)).toBe(1);

  const { routeNo } = await held();
  ok(await driver('PUT', `/trips/${trip}/drive/order`, { routeNo, order: [...points.slice(0, 10), ...next.order], placed: [], source: 'google' }));
  expect((await held()).stops.map(({ pointId }) => pointId)).toEqual([...points.slice(0, 10), ...next.order]);
});

it('keeps the first stop first when asked, without paying for it', async () => {
  const left = [14, 10, 11, 12].map((i) => points[i]!);
  const { next } = await replan({ from: DEPOT, order: left, keepFirst: true });
  expect(next.order[0]).toBe(points[14]);
  expect(next.legs).toHaveLength(5);
  expect(asked).toHaveLength(2);
});

it('leaves two far stops for the trip of tomorrow, which is no failed delivery', async () => {
  const tomorrow = await newTrip('Chuyến mai', '2027-01-04');
  expect((await held()).ahead).toMatchObject([{ id: tomorrow, date: '2027-01-04' }]);
  const { now, next } = await replan({ from: DEPOT, order: points, skip: [points[13], points[14]] });
  expect(next.order).toHaveLength(13);
  expect(now.minutes - next.minutes).toBeGreaterThan(30);

  for (const i of [13, 14]) expect(await send(event(i, 'postponed', { moveTo: tomorrow }))).toBe('applied');
  expect((await detail(tomorrow)).items.map(({ code }) => code)).toEqual(['HD13', 'HD14']);
  expect((await detail(tomorrow)).status).toBe('draft');
  expect(await statusOf(13)).toMatchObject({ status: 'in_trip', needsReview: false });
  // They still belong to what this trip carried, and ending it leaves them where they are.
  for (let i = 0; i < 13; i += 1) await send(event(i, 'delivered'));
  ok(await driver('POST', `/trips/${trip}/complete`, { open: [] }));
  expect(await detail(trip)).toMatchObject({ status: 'done', invoices: COUNT });
  expect((await detail(tomorrow)).items).toHaveLength(2);

  ok(await driver('POST', `/trips/${tomorrow}/invoices/remove`, { ids: [ids[13]] }));
  const catalog = (await driver('GET', '/scan/catalog')).json();
  expect(catalog.invoices.find(({ code }: { code: string }) => code === 'HD13')).toMatchObject({ failed: null, postponed: 1 });
});

it('lets an invoice wait for its day when the chosen trip has left, was cancelled or is unknown', async () => {
  const gone = await newTrip('Đã hủy', '2027-01-04');
  ok(await driver('POST', `/trips/${gone}/cancel`, { version: (await detail(gone)).version }));
  const left = await newTrip('Đã đi', '2027-01-04');
  await t.db.update(trips).set({ status: 'done' }).where(eq(trips.id, left));
  for (const [i, moveTo] of [gone, left, randomUUID(), undefined].entries()) {
    expect(await send(event(i, 'postponed', { moveTo }))).toBe('applied');
    expect(await statusOf(i)).toMatchObject({ status: 'waiting', deliverOn: '2027-01-04' });
  }
});

it('takes postponing back, unless the invoice has gone elsewhere since', async () => {
  const tomorrow = await newTrip('Chuyến mai', '2027-01-04');
  const moved = event(0, 'postponed', { moveTo: tomorrow });
  const waiting = event(1, 'postponed');
  const lost = event(2, 'postponed');
  for (const one of [moved, waiting, lost]) await send(one);
  // Sent twice, or from a second phone.
  expect(await send(moved)).toBe('applied');
  expect(await send(event(0, 'postponed'))).toBe('same');

  for (const [i, one] of [moved, waiting].entries()) {
    expect(await send(event(i, 'pending', { replaces: one.id }))).toBe('applied');
    expect(await statusOf(i)).toMatchObject({ status: 'in_trip', deliverOn: null });
    expect(await send(event(i, 'delivered'))).toBe('applied');
  }
  expect((await detail(tomorrow)).items).toEqual([]);

  const other = await newTrip('Chuyến khác', '2027-01-05');
  ok(await driver('POST', `/trips/${other}/invoices`, { items: [{ id: ids[2], from: null }] }));
  expect(await send(event(2, 'pending', { replaces: lost.id }))).toBe('late');
  expect((await detail(other)).items).toHaveLength(1);
  // The same trip takes it back only through undoing.
  await send(event(3, 'postponed'));
  expect(ok(await driver('POST', `/trips/${trip}/invoices`, { items: [{ id: ids[3], from: null }] })).json().refused).toHaveLength(1);
  expect((await detail(trip)).items).toHaveLength(COUNT);
});

it('finds what to leave to be back in time, with four requests at most', async () => {
  const all = await backBy(24 * 60);
  expect(all).toMatchObject({ leave: [], fits: true });
  expect(asked).toHaveLength(1);

  asked = [];
  const some = await backBy(Math.round(all.minutes) - 40);
  expect(some.fits).toBe(true);
  expect(some.minutes).toBeLessThanOrEqual(all.minutes - 40);
  expect(some.leave.length).toBeGreaterThan(0);
  expect(some.leave).toContain(points[14]);
  expect(asked.length).toBeLessThanOrEqual(4);

  asked = [];
  const from = { lat: 20.1, lng: 105.3 };
  const late = ok(await driver('POST', `/trips/${trip}/drive/return`, { from, order: points, minutes: 20 })).json() as ReturnPlan;
  expect(late).toMatchObject({ fits: false });
  expect(late.leave).toHaveLength(COUNT);
  expect(late.minutes).toBeGreaterThan(60);
  expect(asked.length).toBeLessThanOrEqual(4);
});

it('works out nothing for other people, for other stops, or after the trip', async () => {
  const body = { from: DEPOT, order: points };
  expect((await t.staff('POST', `/trips/${trip}/drive/replan`, body)).statusCode).toBe(403);
  for (const order of [[randomUUID()], [points[0], points[0]]]) {
    expect((await driver('POST', `/trips/${trip}/drive/replan`, { ...body, order })).json().error.code).toBe('VERSION_CONFLICT');
  }
  ok(await driver('POST', `/trips/${trip}/complete`, { open: ids }));
  expect((await driver('POST', `/trips/${trip}/drive/return`, { ...body, minutes: 60 })).json().error.code).toBe('INVALID_TRANSITION');
  expect(asked).toEqual([]);
});

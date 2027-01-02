import { randomUUID } from 'node:crypto';
import { type Coordinates, distanceM, type TripDetail } from '@drms/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { customerLocations, deliveryPoints, routingUsage, tripVersions, warehouses } from '../src/db/schema/index.ts';
import { NoRouteError, type RoutingProvider } from '../src/routing/routing-provider.ts';
import { routingSettings } from '../src/db/schema/index.ts';
import { quotaMonth, spendRequest } from '../src/routing/routing-quota.ts';
import { createImportKit, customer, invoice } from './import-kit.ts';

type Kit = Awaited<ReturnType<typeof createImportKit>>;
type Browser = Kit['staff'];
let t: Kit;
let driver: Browser;
let asked: Coordinates[][] = [];
const SEA = 18;
const drive = (path: Coordinates[]) => {
  asked.push(path);
  if (path.some(({ lat }) => lat === SEA)) throw new NoRouteError();
  return path.slice(1).map((point, i) => ({ km: distanceM(path[i]!, point) / 1_000, minutes: 10, line: 'abc' }));
};
/** Turns every order around, so that its work is easy to recognize. */
const routing: RoutingProvider = {
  maxPoints: 25,
  order: async (start, points, end) => ({ sequence: points.map((_, i) => points.length - 1 - i), legs: drive([start, ...[...points].reverse(), end]) }),
  measure: async (path) => drive(path),
};

beforeAll(async () => {
  t = await createImportKit(routing);
  driver = await t.browser('taixe');
});
afterAll(() => t.close());
let trip: string;
let points: string[];
beforeEach(async () => {
  await t.reset();
  asked = [];
  await t.db.insert(warehouses).values({ orgId: t.orgId, code: 'K1', name: 'Kho chính', address: '', lat: 20.8, lng: 105.3 });
  const codes = ['KH1', 'KH2', 'KH3'];
  await t.run('customers', codes.map((code) => customer(code)));
  await t.run('invoices', codes.map((code, i) => invoice(`HD${i + 1}`, { customerCode: code, name: `Cửa hàng ${code}` })));
  points = [];
  for (const [i, code] of codes.entries()) {
    const id = (await t.detailOf(code)).points[0].id as string;
    points.push(id);
    await t.db.insert(customerLocations).values({ orgId: t.orgId, pointId: id, lat: 20.9 + i / 10, lng: 105.3, source: 'typed' });
  }
  trip = randomUUID();
  await driver('POST', '/trips', { id: trip, name: 'Chuyến A', date: '2027-01-03', regionIds: [], vehicleId: null });
  await add(['HD1', 'HD2', 'HD3']);
});

const read = async (): Promise<TripDetail> => (await driver('GET', `/trips/${trip}`)).json();
async function add(codes: string[]) {
  const items = await Promise.all(codes.map(async (code) => ({ id: (await t.invoiceOf(code))!.id, from: null })));
  const response = await driver('POST', `/trips/${trip}/invoices`, { items });
  expect(response.json().refused, response.body).toEqual([]);
}
const compute = (change: object = {}) => driver('POST', `/trips/${trip}/route/compute`, { way: 'best', order: points, ...change });
const save = async (order: string[], change: object = {}) => driver('PUT', `/trips/${trip}/route`, { version: (await read()).version, order, source: 'google', ...change });

it('works out an order without saving it, and sends coordinates only', async () => {
  const response = await compute();
  expect(response.statusCode, response.body).toBe(200);
  expect(response.json()).toMatchObject({ order: points.toReversed(), minutes: 40 });
  expect(response.json().legs).toHaveLength(4);
  expect(asked).toHaveLength(1);
  expect(asked[0]!.every((point) => Object.keys(point).sort().join() === 'lat,lng')).toBe(true);
  expect(await read()).toMatchObject({ status: 'draft', route: null });
});

it('saves an order with what is known about every stop, and keeps every decision', async () => {
  expect((await save(points.toReversed())).statusCode).toBe(204);
  const saved = await read();
  expect(saved).toMatchObject({ status: 'ready', route: { order: points.toReversed(), source: 'google', stale: false }, depot: { name: 'Kho chính' } });
  expect(saved.items.map(({ code }) => code)).toEqual(['HD3', 'HD2', 'HD1']);
  expect((await save(points, { source: 'manual' })).statusCode).toBe(204);
  const versions = await t.db.select().from(tripVersions).orderBy(tripVersions.no);
  expect(versions.map(({ no, source }) => [no, source])).toEqual([[1, 'google'], [2, 'manual']]);
  expect(versions[0]!.snapshot.stops[0]).toMatchObject({ name: 'Cửa hàng KH3', location: { lng: 105.3 }, invoices: [{ code: 'HD3' }] });
});

it('refuses an order made from an older look at the trip', async () => {
  const { version } = await read();
  await driver('POST', `/trips/${trip}/invoices/remove`, { ids: [(await t.invoiceOf('HD2'))!.id] });
  expect((await save(points, { version })).json().error.code).toBe('VERSION_CONFLICT');
  for (const order of [points, points.slice(1), [points[0]!, points[0]!]]) expect((await save(order)).json().error.code).toBe('VERSION_CONFLICT');
  expect((await compute()).json().error.code).toBe('VERSION_CONFLICT');
  expect((await save([points[0]!, points[2]!])).statusCode).toBe(204);
});

it('marks a route as old when invoices or places change, and keeps its order for what is left', async () => {
  await save(points.toReversed());
  await driver('POST', `/trips/${trip}/invoices/remove`, { ids: [(await t.invoiceOf('HD2'))!.id] });
  expect((await read()).route).toEqual({ order: [points[2], points[0]], source: 'google', stale: true });
  await add(['HD2']);
  expect((await read()).route!.order).toEqual(points.toReversed());

  await save(points);
  const customerId = (await t.customerOf('KH1'))!.id;
  const place = { version: 1, value: { kind: 'coordinates', location: { lat: 21.5, lng: 105 }, source: 'typed' } };
  expect((await driver('PUT', `/customers/${customerId}/points/${points[0]}/location`, place)).statusCode).toBe(204);
  expect(await read()).toMatchObject({ status: 'draft', route: { stale: true } });

  await save(points);
  const [depot] = await t.db.select().from(warehouses);
  const body = { code: 'K1', name: 'Kho chính', address: 'Chỗ mới', active: true, location: { lat: 20.7, lng: 105.3 }, version: 1 };
  const moved = await (await t.browser('admin'))('PUT', `/warehouses/${depot!.id}`, body);
  expect(moved.statusCode, moved.body).toBeLessThan(300);
  expect((await read()).route!.stale).toBe(true);
});

it('says what is missing before asking anybody', async () => {
  await t.db.delete(customerLocations).where(eq(customerLocations.pointId, points[1]!));
  expect((await compute()).json().error.message).toContain('Cửa hàng KH2 chưa có tọa độ');
  await t.db.delete(warehouses);
  expect((await compute()).json().error.message).toContain('Chưa có vị trí kho');
  expect(asked).toEqual([]);
});

it('names the customer no road leads to', async () => {
  await t.db.update(customerLocations).set({ lat: SEA }).where(eq(customerLocations.pointId, points[1]!));
  expect((await compute()).json().error).toMatchObject({ code: 'ROUTE_UNREACHABLE', message: expect.stringContaining('Cửa hàng KH2') });
});

it('refuses more than 30 stops and says what to do', async () => {
  const { id: customerId } = (await t.customerOf('KH1'))!;
  const extra = Array.from({ length: 28 }, (_, i) => ({ orgId: t.orgId, customerId, key: `noi ${i}`, address: `Nơi ${i}` }));
  const rows = await t.db.insert(deliveryPoints).values(extra).returning({ id: deliveryPoints.id });
  await t.run('invoices', rows.map((_, i) => invoice(`HX${i}`, { recipientAddress: `Nơi ${i}` })));
  await add(rows.map((_, i) => `HX${i}`));
  const { stops, items } = await read();
  expect(stops).toBe(31);
  expect((await compute({ order: [...new Set(items.map(({ pointId }) => pointId))] })).json().error.message).toContain('tối đa 30. Chuyển bớt');
});

it('keeps the trips of others closed to a driver', async () => {
  await t.addUser('toan', 'driver').catch(() => undefined);
  const other = await t.browser('toan');
  expect((await other('POST', `/trips/${trip}/route/compute`, { way: 'best', order: points })).statusCode).toBe(403);
  expect((await other('PUT', `/trips/${trip}/route`, { version: 1, order: points, source: 'manual' })).statusCode).toBe(403);
});

it('lets exactly as many requests through as are left this month', async () => {
  const month = quotaMonth(new Date());
  await t.db.insert(routingUsage).values({ month, requests: 98 });
  await t.db.insert(routingSettings).values({ monthlyCap: 100 });
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => spendRequest(t.db)));
  expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(2);
  expect((await t.db.select().from(routingUsage))[0]!.requests).toBe(100);
});

it('never goes over with a dear request, nor over what the service itself gives', async () => {
  await t.db.insert(routingUsage).values({ month: quotaMonth(new Date()), requests: 90 });
  await t.db.insert(routingSettings).values({ monthlyCap: 100 });
  await expect(spendRequest(t.db, 11)).rejects.toMatchObject({ code: 'PROVIDER_QUOTA' });
  await expect(spendRequest(t.db, 1, 90)).rejects.toMatchObject({ code: 'PROVIDER_QUOTA' });
  await spendRequest(t.db, 10);
  expect((await t.db.select().from(routingUsage))[0]!.requests).toBe(100);
});

it('changes months at midnight in Vietnam', () => {
  expect(quotaMonth(new Date('2027-01-31T16:59:00Z'))).toBe('2027-01');
  expect(quotaMonth(new Date('2027-01-31T17:01:00Z'))).toBe('2027-02');
});

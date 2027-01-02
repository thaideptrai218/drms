import { randomUUID } from 'node:crypto';
import type { DeliveryEvent, DriverTrip, Outcome, TripDetail } from '@drms/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { customerLocations, customers, deliveryEvents, tripInvoices, trips, tripVersions, vehicles, warehouses } from '../src/db/schema/index.ts';
import { createImportKit, customer, invoice } from './import-kit.ts';

type Kit = Awaited<ReturnType<typeof createImportKit>>;
type Browser = Kit['staff'];
let t: Kit;
let driver: Browser;
let admin: Browser;
let trip: string;
let ids: Record<string, string>;
let points: string[];

beforeAll(async () => {
  t = await createImportKit();
  driver = await t.browser('taixe');
  admin = await t.browser('admin');
});
afterAll(() => t.close());

/** HD1 and HD2 go to the same shop, HD3 and HD4 to shops of their own; HD5 stays behind. */
beforeEach(async () => {
  await t.reset();
  await t.db.insert(warehouses).values({ orgId: t.orgId, code: 'K1', name: 'Kho chính', address: '', lat: 20.8, lng: 105.3 });
  const codes = ['KH1', 'KH2', 'KH3', 'KH4'];
  await t.run('customers', codes.map((code) => customer(code)));
  await t.run('invoices', ['KH1', 'KH1', 'KH2', 'KH3', 'KH4'].map((code, i) => invoice(`HD${i + 1}`, { customerCode: code, name: `Cửa hàng ${code}` })));
  ids = {};
  for (const code of ['HD1', 'HD2', 'HD3', 'HD4', 'HD5']) ids[code] = (await t.invoiceOf(code))!.id;
  points = [];
  for (const [i, code] of codes.entries()) {
    const id = (await t.detailOf(code)).points[0].id as string;
    points.push(id);
    await t.db.insert(customerLocations).values({ orgId: t.orgId, pointId: id, lat: 20.9 + i / 10, lng: 105.3, source: 'typed' });
  }
  trip = await prepare('Chuyến A', ['HD1', 'HD2', 'HD3', 'HD4']);
});

const ok = <T extends { statusCode: number; body: string }>(response: T) => {
  expect(response.statusCode, response.body).toBeLessThan(300);
  return response;
};
const detail = async (id = trip): Promise<TripDetail> => ok(await driver('GET', `/trips/${id}`)).json();
const drive = async (): Promise<DriverTrip> => ok(await driver('GET', `/trips/${trip}/drive`)).json();
const add = (id: string, codes: string[]) => driver('POST', `/trips/${id}/invoices`, { items: codes.map((code) => ({ id: ids[code], from: null })) });
async function prepare(name: string, codes: string[], vehicleId: string | null = null) {
  const id = randomUUID();
  ok(await driver('POST', '/trips', { id, name, date: '2027-01-03', regionIds: [], vehicleId }));
  expect(ok(await add(id, codes)).json().refused).toEqual([]);
  const { version, items } = await detail(id);
  ok(await driver('PUT', `/trips/${id}/route`, { version, order: [...new Set(items.map(({ pointId }) => pointId))], source: 'manual' }));
  return id;
}
it('shows a photo that was taken after the route was saved', async () => {
  const [stop] = (await drive()).stops;
  expect(stop!.photo).toBeNull();
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(100, 7)]);
  ok(await admin('PUT', `/customers/${stop!.customerId}/photo`, jpeg, { 'content-type': 'image/jpeg' }));
  expect((await drive()).stops.map(({ photo }) => photo !== null)).toEqual([true, false, false]);
  ok(await admin('DELETE', `/customers/${stop!.customerId}/photo`));
  expect((await drive()).stops[0]!.photo).toBeNull();
});

const start = async (id = trip) => driver('POST', `/trips/${id}/start`, { version: (await detail(id)).version });
const event = (code: string, outcome: Outcome, change: Partial<DeliveryEvent> = {}): DeliveryEvent => ({
  id: randomUUID(),
  invoiceId: ids[code]!,
  outcome,
  reason: outcome === 'delivered' || outcome === 'pending' ? null : 'absent',
  date: outcome === 'rescheduled' ? '2027-01-06' : null,
  replaces: null,
  at: '2027-01-02T03:00:00.000Z',
  gps: null,
  gpsProblem: 'denied',
  ...change,
});
const send = async (one: DeliveryEvent, id = trip) => ok(await driver('POST', `/trips/${id}/events`, one)).json().verdict as string;
const statusOf = async (code: string) => (await t.invoiceOf(code))!.status;
const complete = (open: string[] = [], id = trip) => driver('POST', `/trips/${id}/complete`, { open: open.map((code) => ids[code]) });
const office = (code: string, outcome: Outcome, change: object = {}) =>
  admin('POST', `/trips/${trip}/results`, { invoiceId: ids[code], outcome, reason: outcome === 'delivered' ? null : 'absent', date: null, why: 'Đã gọi khách', ...change });

it('starts once, and takes along what was known when the route was saved', async () => {
  const first = ok(await start()).json() as DriverTrip;
  expect(first).toMatchObject({ status: 'running', depot: { name: 'Kho chính' }, results: {} });
  expect(first.stops.map(({ invoices }) => invoices.map(({ code }) => code))).toEqual([['HD1', 'HD2'], ['HD3'], ['HD4']]);
  ok(await driver('POST', `/trips/${trip}/start`, { version: 1 }));
  await t.db.update(customers).set({ name: 'Tên mới' });
  expect((await drive()).stops[0]!.name).toBe('Cửa hàng KH1');
});

it('lets one person and one vehicle be on one trip at a time', async () => {
  const other = await prepare('Chuyến B', ['HD5']);
  ok(await start());
  expect((await start(other)).json().error.message).toContain('Kết thúc chuyến đó');

  // Somebody else with the same vehicle.
  const [vehicle] = await t.db.insert(vehicles).values({ orgId: t.orgId, plate: randomUUID(), name: 'Xe tải', energyType: 'diesel' }).returning();
  await t.db.update(trips).set({ vehicleId: vehicle!.id });
  const second = await t.addUser(`taixe.${randomUUID().slice(0, 8)}`, 'driver');
  await t.db.update(trips).set({ assigneeId: second.id }).where(eq(trips.id, other));
  const response = await (await t.browser(second.username))('POST', `/trips/${other}/start`, { version: 3 });
  expect(response.json().error).toMatchObject({ code: 'DUPLICATE', message: expect.stringContaining('Xe này đang đi chuyến khác') });
});

it('counts a result once however often it is sent', async () => {
  await start();
  const done = event('HD1', 'delivered', { gps: { lat: 20.9, lng: 105.3, accuracyM: 12 }, gpsProblem: null });
  for (let i = 0; i < 3; i += 1) expect(await send(done)).toBe('applied');
  expect(await t.db.$count(deliveryEvents)).toBe(1);
  expect([await statusOf('HD1'), await statusOf('HD2')]).toEqual(['delivered', 'in_trip']);
  expect((await detail()).items.find(({ code }) => code === 'HD1')!.result).toMatchObject({ outcome: 'delivered' });
});

it('joins two phones that agree, and keeps both results when they do not', async () => {
  await start();
  await send(event('HD1', 'delivered'));
  expect(await send(event('HD1', 'delivered'))).toBe('same');
  expect(await (await admin('GET', '/reviews')).json()).toEqual([]);

  expect(await send(event('HD1', 'failed'))).toBe('conflict');
  expect(await statusOf('HD1')).toBe('delivered');
  const [review] = (await admin('GET', '/reviews')).json();
  expect(review).toMatchObject({ code: 'HD1', trip: { id: trip } });
  expect(review.events.map(({ verdict }: { verdict: string }) => verdict)).toEqual(['applied', 'same', 'conflict']);

  ok(await office('HD1', 'failed'));
  expect(await statusOf('HD1')).toBe('in_trip');
  expect((await admin('GET', '/reviews')).json()).toEqual([]);
  const [settled] = (await admin('GET', '/reviews?state=settled')).json();
  expect(settled).toMatchObject({ code: review.code, settled: true });
  expect(settled.events.at(-1)).toMatchObject({ office: true, verdict: 'applied' });
  expect(await t.db.$count(deliveryEvents)).toBe(4);
  const history = (await driver('GET', `/invoices/${ids.HD1}/history`)).json();
  expect(history.at(-1)).toMatchObject({ outcome: 'failed', office: true, why: 'Đã gọi khách', by: 'admin' });
});

it('takes a result back and accepts another one', async () => {
  await start();
  const wrong = event('HD3', 'delivered');
  await send(wrong);
  expect(await send(event('HD3', 'pending', { replaces: wrong.id }))).toBe('applied');
  expect(await statusOf('HD3')).toBe('in_trip');
  expect(await send(event('HD3', 'rescheduled'))).toBe('applied');
});

it('adds an invoice on the road, at the end and for the driver only', async () => {
  await start();
  const items = [{ id: ids.HD5, from: null }];
  expect((await t.staff('POST', `/trips/${trip}/invoices`, { items })).json().error.code).toBe('INVALID_TRANSITION');
  await t.db.delete(customerLocations).where(eq(customerLocations.pointId, points[3]!));
  expect((await add(trip, ['HD5'])).json().error.message).toContain('chưa có tọa độ');
  expect(await statusOf('HD5')).toBe('waiting');
  await t.db.insert(customerLocations).values({ orgId: t.orgId, pointId: points[3]!, lat: 21.2, lng: 105.3, source: 'typed' });
  ok(await add(trip, ['HD5']));
  const now = await drive();
  expect(now.status).toBe('running');
  expect(now.stops.map(({ pointId }) => pointId)).toEqual(points);
  expect((await driver('POST', `/trips/${trip}/invoices/remove`, { ids: [ids.HD5] })).json().error.code).toBe('INVALID_TRANSITION');
});

it('saves a new order on the road, and refuses one made from an older order', async () => {
  const { routeNo } = ok(await start()).json() as DriverTrip;
  const retry = event('HD1', 'retry_end');
  await send(retry);
  const order = [points[1]!, points[0]!, points[2]!];
  const body = { routeNo, order, placed: [retry.id], source: 'manual' };
  expect(ok(await driver('PUT', `/trips/${trip}/drive/order`, body)).json()).toEqual({ routeNo: routeNo + 1 });
  expect(await drive()).toMatchObject({ routeNo: routeNo + 1, placed: [retry.id] });
  expect((await driver('PUT', `/trips/${trip}/drive/order`, body)).json().error.code).toBe('VERSION_CONFLICT');
  expect((await driver('PUT', `/trips/${trip}/drive/order`, { ...body, routeNo: routeNo + 1, order: order.slice(1) })).json().error.code).toBe('VERSION_CONFLICT');
  expect(await t.db.$count(tripVersions)).toBe(2);
});

it('ends a trip: what was not delivered waits again, and the trip still shows it', async () => {
  await start();
  await send(event('HD1', 'delivered'));
  await send(event('HD3', 'rescheduled'));
  // Coming back at the end of the way still has to be done.
  await send(event('HD4', 'retry_end'));
  expect((await driver('GET', '/trips')).json().open[0]).toMatchObject({ invoices: 4, settled: 2 });
  expect(await detail()).toMatchObject({ invoices: 4, settled: 2 });
  expect((await complete([])).json().error.code).toBe('VERSION_CONFLICT');
  ok(await complete(['HD2', 'HD4']));
  ok(await complete(['HD2', 'HD4']));
  expect(await Promise.all(['HD1', 'HD2', 'HD3', 'HD4'].map(statusOf))).toEqual(['delivered', 'waiting', 'waiting', 'waiting']);
  expect((await t.invoiceOf('HD3'))!.deliverOn).toBe('2027-01-06');
  const closed = await detail();
  expect(closed).toMatchObject({ status: 'done', invoices: 4, settled: null, stops: 3 });
  // Free to go along with the next trip.
  await prepare('Chuyến B', ['HD2', 'HD3']);
  expect((await detail()).items).toHaveLength(4);
});

it('keeps a result that arrives after the trip ended, and asks an admin', async () => {
  await start();
  await send(event('HD1', 'delivered'));
  ok(await complete(['HD2', 'HD3', 'HD4']));
  expect(await send(event('HD1', 'delivered'))).toBe('same');
  expect(await send(event('HD2', 'delivered'))).toBe('late');
  expect(await statusOf('HD2')).toBe('waiting');
  const next = await prepare('Chuyến B', ['HD2', 'HD5']);
  ok(await office('HD2', 'delivered'));
  expect(await statusOf('HD2')).toBe('delivered');
  expect(await detail(next)).toMatchObject({ status: 'draft', invoices: 1 });
  expect((await detail()).items.find(({ code }) => code === 'HD2')).toMatchObject({ needsReview: false, result: { outcome: 'delivered' } });
});

it('lets an admin correct a closed trip, with a reason, but not pull an invoice out of a running one', async () => {
  await start();
  await send(event('HD1', 'delivered'));
  ok(await complete(['HD2', 'HD3', 'HD4']));
  expect((await office('HD1', 'failed', { why: ' ' })).statusCode).toBe(400);
  ok(await office('HD1', 'failed'));
  expect(await statusOf('HD1')).toBe('waiting');
  expect(await t.db.$count(tripInvoices, eq(tripInvoices.returned, true))).toBe(4);
  const next = await prepare('Chuyến B', ['HD1']);
  ok(await start(next));
  expect((await office('HD1', 'delivered')).json().error.message).toContain('đang đi ở chuyến Chuyến B');
  expect((await t.staff('POST', `/trips/${trip}/results`, {})).statusCode).toBe(403);
});

it('hears nobody but the driver of the trip', async () => {
  await start();
  for (const other of [t.staff, admin]) {
    expect((await other('POST', `/trips/${trip}/events`, event('HD1', 'delivered'))).statusCode).toBe(403);
    expect((await other('GET', `/trips/${trip}/drive`)).statusCode).toBe(403);
    expect((await other('POST', `/trips/${trip}/complete`, { open: [] })).statusCode).toBe(403);
  }
});

import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { addDays, type Coordinates, distanceM, encodeLine, sketchOrder, vietnamDate } from '@drms/shared';
import { eq } from 'drizzle-orm';
import { customerLocations, customerPhotos, deliveryEvents, users, warehouses } from '../src/db/schema/index.ts';
import type { RoutingProvider } from '../src/routing/routing-provider.ts';
import { createImportKit, customer, invoice } from './import-kit.ts';

/**
 * The real API on an empty in-memory database, for the browser tests of the web app: two drivers,
 * each with a trip of five stops that is ready to go. Everything is gone when the process ends.
 */
/** Stands in for the road service: straight roads at 30 km an hour. */
const drive = (path: Coordinates[]) => path.slice(1).map((point, i) => ({ km: distanceM(path[i]!, point) / 1_000, minutes: distanceM(path[i]!, point) / 500, line: encodeLine([path[i]!, point]) }));
const routing: RoutingProvider = {
  maxPoints: 25,
  order: async (start, points, end) => {
    const sequence = sketchOrder(start, points, end);
    return { sequence, legs: drive([start, ...sequence.map((i) => points[i]!), end]) };
  },
  measure: async (path) => drive(path),
};
const [port, origin] = [Number(process.env.PORT), process.env.WEB_ORIGIN!];
const t = await createImportKit(routing, origin);
await t.db.insert(warehouses).values({ orgId: t.orgId, code: 'K1', name: 'Kho chính', address: '', lat: 20.82, lng: 105.34 });
const codes = Array.from({ length: 10 }, (_, i) => `KH${i + 1}`);
await t.run('customers', codes.map((code) => customer(code)));
await t.run('invoices', [...codes, 'KH1', 'KH1'].map((code, i) => invoice(`HD${i + 1}`, { customerCode: code, name: `Cửa hàng ${i + 1}` })));
// The second five zigzag, so that there is something to gain from another order.
const placeOf = (i: number) => (i < 5 ? { lat: 20.7 - i / 20, lng: 105.3 - i / 30 } : { lat: [20.78, 20.5, 20.76, 20.45, 20.74][i - 5]!, lng: 105.34 });
for (const [i, code] of codes.entries()) {
  await t.db.insert(customerLocations).values({ orgId: t.orgId, pointId: (await t.detailOf(code)).points[0].id, ...placeOf(i), source: 'typed' });
}
const shopFront = await readFile(new URL('../../web/public/icon-192.png', import.meta.url));
const [somebody] = await t.db.select().from(users);
await t.db.insert(customerPhotos).values({ customerId: (await t.detailOf('KH8')).id, jpeg: shopFront, updatedBy: somebody!.id });

type Browser = typeof t.staff;
async function newTrip(driver: Browser, name: string, date: string, numbers: number[]) {
  const id = randomUUID();
  await driver('POST', '/trips', { id, name, date, regionIds: [], vehicleId: null });
  if (!numbers.length) return id;
  const items = await Promise.all(numbers.map(async (no) => ({ id: (await t.invoiceOf(`HD${no}`))!.id, from: null })));
  await driver('POST', `/trips/${id}/invoices`, { items });
  const trip = (await driver('GET', `/trips/${id}`)).json();
  // Invoices that were added together come sorted by their code, where HD10 is before HD6.
  const sorted = trip.items.toSorted((a: { code: string }, b: { code: string }) => a.code.localeCompare(b.code, 'vi', { numeric: true }));
  const order = [...new Set(sorted.map(({ pointId }: { pointId: string }) => pointId))];
  await driver('PUT', `/trips/${id}/route`, { version: trip.version, order, source: 'manual' });
  return id;
}
const id = await newTrip(await t.browser('taixe'), 'Tân Lạc', '2027-01-03', [1, 2, 3, 4, 5]);
const second = await t.addUser('taixe.hai', 'driver');
const other = await t.browser(second.username);
const changed = await newTrip(other, 'Lạc Sơn', '2027-01-03', [6, 7, 8, 9, 10]);
await newTrip(other, 'Chuyến mai', addDays(vietnamDate(new Date()), 1), []);
// A finished day for the report: two papers for one shop, one of them brought back.
const office = await newTrip(t.staff, 'Hôm trước', '2027-01-02', [11, 12]);
await t.staff('POST', `/trips/${office}/start`, { version: (await t.staff('GET', `/trips/${office}`)).json().version });
for (const [no, outcome, reason] of [[11, 'delivered', null], [12, 'failed', 'absent']] as const) {
  const event = { id: randomUUID(), invoiceId: (await t.invoiceOf(`HD${no}`))!.id, outcome, reason, date: null, replaces: null };
  await t.staff('POST', `/trips/${office}/events`, { ...event, at: '2027-01-02T03:00:00.000Z', gps: null, gpsProblem: null });
}
await t.app.listen({ port, host: '127.0.0.1' });

/** What really reached the database, which no screen shows. */
createServer(async (request, response) => {
  const trip = { '/lac-son': changed, '/hom-truoc': office }[request.url ?? ''] ?? id;
  const events = await t.db.select().from(deliveryEvents).where(eq(deliveryEvents.tripId, trip));
  response.setHeader('content-type', 'application/json').end(JSON.stringify({ trip, events }));
}).listen(port + 1, '127.0.0.1');

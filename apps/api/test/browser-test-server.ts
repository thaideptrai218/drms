import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { deliveryEvents, customerLocations, warehouses } from '../src/db/schema/index.ts';
import { createImportKit, customer, invoice } from './import-kit.ts';

/**
 * The real API on an empty in-memory database, for the browser tests of the web app: one driver
 * with a trip of five stops that is ready to go. Everything is gone when the process ends.
 */
const [port, origin] = [Number(process.env.PORT), process.env.WEB_ORIGIN!];
const t = await createImportKit(undefined, origin);
await t.db.insert(warehouses).values({ orgId: t.orgId, code: 'K1', name: 'Kho chính', address: '', lat: 20.82, lng: 105.34 });
const codes = ['KH1', 'KH2', 'KH3', 'KH4', 'KH5'];
await t.run('customers', codes.map((code) => customer(code)));
await t.run('invoices', codes.map((code, i) => invoice(`HD${i + 1}`, { customerCode: code, name: `Cửa hàng ${i + 1}` })));
for (const [i, code] of codes.entries()) {
  await t.db.insert(customerLocations).values({ orgId: t.orgId, pointId: (await t.detailOf(code)).points[0].id, lat: 20.7 - i / 20, lng: 105.3 - i / 30, source: 'typed' });
}
const driver = await t.browser('taixe');
const id = randomUUID();
const items = await Promise.all(codes.map(async (_, i) => ({ id: (await t.invoiceOf(`HD${i + 1}`))!.id, from: null })));
await driver('POST', '/trips', { id, name: 'Tân Lạc', date: '2027-01-03', regionIds: [], vehicleId: null });
await driver('POST', `/trips/${id}/invoices`, { items });
const trip = (await driver('GET', `/trips/${id}`)).json();
await driver('PUT', `/trips/${id}/route`, { version: trip.version, order: trip.items.map(({ pointId }: { pointId: string }) => pointId), source: 'manual' });
await t.app.listen({ port, host: '127.0.0.1' });

/** What really reached the database, which no screen shows. */
createServer(async (_, response) => {
  const events = await t.db.select().from(deliveryEvents);
  response.setHeader('content-type', 'application/json').end(JSON.stringify({ trip: id, events }));
}).listen(port + 1, '127.0.0.1');

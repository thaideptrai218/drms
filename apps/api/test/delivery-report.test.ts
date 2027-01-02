import { randomUUID } from 'node:crypto';
import { type DeliveryReport, type FailReason, type Outcome, undelivered } from '@drms/shared';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { customerLocations, warehouses } from '../src/db/schema/index.ts';
import { createImportKit, customer, invoice } from './import-kit.ts';

type Kit = Awaited<ReturnType<typeof createImportKit>>;
let t: Kit;
let driver: Kit['staff'];
let admin: Kit['staff'];
let ids: string[];

beforeAll(async () => {
  t = await createImportKit();
  driver = await t.browser('taixe');
  admin = await t.browser('admin');
});
afterAll(() => t.close());

/** 25 invoices for 10 shops, so that counting stops would give another answer. */
beforeEach(async () => {
  await t.reset();
  await t.db.insert(warehouses).values({ orgId: t.orgId, code: 'K1', name: 'Kho chính', address: '', lat: 20.8, lng: 105.3 });
  const shops = Array.from({ length: 10 }, (_, i) => `KH${i}`);
  await t.run('customers', shops.map((code) => customer(code)));
  await t.run('invoices', Array.from({ length: 25 }, (_, i) => invoice(`HD${i}`, { customerCode: `KH${i % 10}`, name: `Cửa hàng ${i % 10}` })));
  ids = [];
  for (let i = 0; i < 25; i += 1) ids.push((await t.invoiceOf(`HD${i}`))!.id);
  for (const code of shops) {
    await t.db.insert(customerLocations).values({ orgId: t.orgId, pointId: (await t.detailOf(code)).points[0].id, lat: 20.9, lng: 105.3, source: 'typed' });
  }
});

const ok = <T extends { statusCode: number; body: string }>(response: T) => {
  expect(response.statusCode, response.body).toBeLessThan(300);
  return response;
};
async function leave(name: string, date: string, invoices: string[], who = driver) {
  const id = randomUUID();
  ok(await who('POST', '/trips', { id, name, date, regionIds: [], vehicleId: null }));
  ok(await who('POST', `/trips/${id}/invoices`, { items: invoices.map((each) => ({ id: each, from: null })) }));
  const read = async () => (await who('GET', `/trips/${id}`)).json();
  const { version, items } = await read();
  ok(await who('PUT', `/trips/${id}/route`, { version, order: [...new Set(items.map(({ pointId }: { pointId: string }) => pointId))], source: 'manual' }));
  ok(await who('POST', `/trips/${id}/start`, { version: (await read()).version }));
  return id;
}
async function say(trip: string, invoiceId: string, outcome: Outcome, reason: FailReason | null = null) {
  const date = outcome === 'rescheduled' || outcome === 'postponed' ? '2027-01-09' : null;
  const body = { id: randomUUID(), invoiceId, outcome, reason, date, replaces: null, at: '2027-01-03T03:00:00.000Z', gps: null, gpsProblem: null };
  ok(await driver('POST', `/trips/${trip}/events`, body));
}
const report = async (query = 'from=2027-01-03&to=2027-01-03', who = t.staff): Promise<DeliveryReport> => ok(await who('GET', `/reports/delivery?${query}`)).json();

it('counts 25 invoices as 20 delivered and 5 not, whatever the number of stops', async () => {
  const trip = await leave('Chuyến A', '2027-01-03', ids);
  // Tried twice, and delivered the second time: one invoice.
  await say(trip, ids[0]!, 'retry_end', 'absent');
  for (let i = 0; i < 20; i += 1) await say(trip, ids[i]!, 'delivered');
  await say(trip, ids[20]!, 'failed', 'refused');
  await say(trip, ids[21]!, 'failed', 'absent');
  await say(trip, ids[22]!, 'retry_end', 'absent');
  await say(trip, ids[23]!, 'rescheduled', 'other_day');
  await say(trip, ids[24]!, 'rescheduled', 'absent');
  const counts = { total: 25, delivered: 20, failed: 2, retry: 1, rescheduled: 2, postponed: 0, open: 0 };
  const running = await report();
  expect(running).toMatchObject({ counts, needsReview: 0, trips: [{ id: trip, status: 'running', counts }] });
  expect(undelivered(running.counts)).toBe(5);
  expect(running.reasons[0]).toEqual({ reason: 'absent', times: 3 });

  // Coming home changes nothing about it, and neither does the next trip on another day.
  ok(await driver('POST', `/trips/${trip}/complete`, { open: [ids[22]] }));
  expect((await report()).counts).toEqual(counts);
  const next = await leave('Chuyến B', '2027-01-04', [ids[22]!, ids[23]!]);
  await say(next, ids[22]!, 'delivered');
  expect((await report()).counts).toEqual(counts);
  // Over both days each invoice counts once, with its best result.
  const both = await report('from=2027-01-03&to=2027-01-04');
  expect(both.counts).toMatchObject({ total: 25, delivered: 21, open: 1 });
  expect(both.trips.map(({ name, counts: { total } }) => `${name} ${total}`)).toEqual(['Chuyến B 2', 'Chuyến A 25']);
});

it('keeps what was left for another day apart from failures', async () => {
  const trip = await leave('Chuyến A', '2027-01-03', ids.slice(0, 4));
  await say(trip, ids[0]!, 'postponed');
  await say(trip, ids[1]!, 'delivered');
  const { counts, reasons } = await report();
  expect(counts).toMatchObject({ total: 4, delivered: 1, postponed: 1, open: 2 });
  expect(undelivered(counts)).toBe(2);
  expect(reasons).toEqual([]);

  const csv = ok(await t.staff('GET', '/reports/delivery.csv?from=2027-01-03&to=2027-01-03'));
  expect(csv.headers['content-type']).toContain('text/csv');
  const lines = csv.body.trim().split('\r\n');
  expect(lines).toHaveLength(5);
  expect(lines[1]).toBe('2027-01-03,Chuyến A,taixe,HD0,Cửa hàng KH0,Để hôm khác,,2027-01-09,');
});

it('shows drivers only their own trips, and the others one person when asked', async () => {
  await leave('Của tài xế', '2027-01-03', [ids[0]!]);
  await leave('Của quản trị', '2027-01-03', [ids[1]!], admin);
  const all = await report();
  expect(all.trips).toHaveLength(2);
  const other = all.trips.find(({ name }) => name === 'Của quản trị')!.driver.id;
  expect((await report(`from=2027-01-03&to=2027-01-03&driverId=${other}`)).trips.map(({ name }) => name)).toEqual(['Của quản trị']);
  expect((await report(`from=2027-01-03&to=2027-01-03&driverId=${other}`, driver)).trips.map(({ name }) => name)).toEqual(['Của tài xế']);
  for (const query of ['from=2027-01-04&to=2027-01-03', 'from=2026-01-01&to=2027-01-03', '']) {
    expect((await t.staff('GET', `/reports/delivery?${query}`)).statusCode).toBe(400);
  }
});

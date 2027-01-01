import { randomUUID } from 'node:crypto';
import type { AddInvoicesResult, ScanCatalog, TripDetail } from '@drms/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { auditLogs, deliveryPoints, tripInvoices, vehicles } from '../src/db/schema/index.ts';
import { createImportKit, customer, invoice, LINK } from './import-kit.ts';

type Kit = Awaited<ReturnType<typeof createImportKit>>;
type Browser = Kit['staff'];
let t: Kit;
let driver: Browser;
let second: Browser;
let secondId: string;

beforeAll(async () => {
  t = await createImportKit();
  secondId = (await t.addUser('toan', 'driver')).id;
  driver = await t.browser('taixe');
  second = await t.browser('toan');
});
afterAll(() => t.close());
beforeEach(async () => {
  await t.reset();
  await t.run('customers', [customer('KH1'), customer('KH2')]);
  await t.run('invoices', [invoice('HD1'), invoice('HD2'), invoice('HD3', { customerCode: 'KH2', name: 'Cửa hàng KH2' })]);
});

const input = (change: object = {}) => ({ name: 'Trả hàng 03/01', date: '2027-01-03', regionIds: [], vehicleId: null, ...change });
async function newTrip(who: Browser, change: object = {}) {
  const id = randomUUID();
  const response = await who('POST', '/trips', { id, ...input(change) });
  expect(response.statusCode, response.body).toBe(201);
  return id;
}
const idOf = async (code: string) => (await t.invoiceOf(code))!.id;
const statusOf = async (code: string) => (await t.invoiceOf(code))!.status;
const read = async (who: Browser, id: string): Promise<TripDetail> => (await who('GET', `/trips/${id}`)).json();
const codesIn = async (who: Browser, id: string) => (await read(who, id)).items.map(({ code }) => code).sort();
async function add(who: Browser, trip: string, codes: string[], from: string | null = null): Promise<AddInvoicesResult> {
  const items = await Promise.all(codes.map(async (code) => ({ id: await idOf(code), from })));
  const response = await who('POST', `/trips/${trip}/invoices`, { items });
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

it('fills a trip, counts invoices and stops, and lets invoices go again', async () => {
  const trip = await newTrip(driver);
  expect((await add(driver, trip, ['HD1', 'HD2', 'HD3'])).added).toHaveLength(3);
  expect(await read(driver, trip)).toMatchObject({ invoices: 3, stops: 2, status: 'draft', canEdit: true, assignee: { name: 'taixe' } });
  expect(await statusOf('HD1')).toBe('in_trip');

  await driver('POST', `/trips/${trip}/invoices/remove`, { ids: [await idOf('HD1')] });
  await driver('POST', `/trips/${trip}/invoices/remove`, { ids: [await idOf('HD1')] });
  expect(await codesIn(driver, trip)).toEqual(['HD2', 'HD3']);
  expect(await statusOf('HD1')).toBe('waiting');
  expect((await read(driver, trip)).takenOut).toEqual([]);

  // Undo.
  expect((await add(driver, trip, ['HD1'])).added).toHaveLength(1);
  expect(await codesIn(driver, trip)).toEqual(['HD1', 'HD2', 'HD3']);
});

it('makes one trip and one entry when the phone sends twice', async () => {
  const id = randomUUID();
  for (let time = 0; time < 2; time += 1) expect((await driver('POST', '/trips', { id, ...input() })).statusCode).toBe(201);
  await add(driver, id, ['HD1']);
  expect(await add(driver, id, ['HD1'])).toMatchObject({ added: [await idOf('HD1')], refused: [] });
  expect(await t.db.$count(tripInvoices)).toBe(1);
  // The id of a trip that belongs to another driver is not accepted.
  expect((await second('POST', '/trips', { id, ...input() })).statusCode).toBe(403);
});

it('tells the slower person who took the invoice, and still adds the rest', async () => {
  const mine = await newTrip(driver);
  const other = await newTrip(second, { name: 'Chuyến của Toàn' });
  await add(second, other, ['HD1']);
  const result = await add(driver, mine, ['HD1', 'HD2']);
  expect(result.added).toEqual([await idOf('HD2')]);
  expect(result.refused).toEqual([{ id: await idOf('HD1'), code: 'HD1', message: 'toan vừa lấy vào chuyến Chuyến của Toàn.' }]);
  expect(await codesIn(second, other)).toEqual(['HD1']);
});

it('moves an invoice between trips of one driver without a notice', async () => {
  const [first, next] = [await newTrip(driver), await newTrip(driver)];
  await add(driver, first, ['HD1', 'HD2']);
  expect((await add(driver, next, ['HD1'], first)).added).toHaveLength(1);
  expect(await codesIn(driver, first)).toEqual(['HD2']);
  expect(await codesIn(driver, next)).toEqual(['HD1']);
  expect((await read(driver, first)).takenOut).toEqual([]);
});

it('lets only the warehouse move invoices away from a driver, who is then told', async () => {
  const theirs = await newTrip(second);
  const mine = await newTrip(driver, { name: 'Đích' });
  await add(second, theirs, ['HD1']);
  const refused = await add(driver, mine, ['HD1'], theirs);
  expect(refused.refused[0]!.message).toContain('Nhờ toan hoặc kho chuyển sang');

  expect((await add(t.staff, mine, ['HD1'], theirs)).added).toHaveLength(1);
  expect((await read(second, theirs)).takenOut).toEqual([{ code: 'HD1', by: 'kho', to: 'Đích' }]);
  // Somebody else looking at the trip does not clear the notice.
  await t.staff('POST', `/trips/${theirs}/seen`);
  expect((await read(second, theirs)).takenOut).toHaveLength(1);
  await second('POST', `/trips/${theirs}/seen`);
  expect((await read(second, theirs)).takenOut).toEqual([]);
});

it('keeps drivers out of the trips of others', async () => {
  const theirs = await newTrip(second);
  const { version } = await read(second, theirs);
  for (const [method, path, body] of [
    ['GET', '', undefined],
    ['PUT', '', { ...input(), version }],
    ['POST', '/cancel', { version }],
    ['POST', '/seen', undefined],
    ['POST', '/invoices', { items: [{ id: await idOf('HD1'), from: null }] }],
    ['POST', '/invoices/remove', { ids: [await idOf('HD1')] }],
  ] as const) {
    const response = await driver(method, `/trips/${theirs}${path}`, body);
    expect(`${path} ${response.statusCode}`).toBe(`${path} 403`);
    expect(response.json().error.message).toContain('toan');
  }
  expect((await driver('GET', '/trips')).json().open).toEqual([]);
  expect((await second('GET', '/trips')).json().open).toHaveLength(1);
  expect((await t.staff('GET', `/trips?assigneeId=${secondId}`)).json().open).toHaveLength(1);
  // Asking for somebody else's list gives a driver their own.
  expect((await driver('GET', `/trips?assigneeId=${secondId}`)).json().open).toEqual([]);
});

it('lets drivers make trips only for themselves and the warehouse for anyone active', async () => {
  const body = () => ({ id: randomUUID(), ...input({ assigneeId: secondId }) });
  expect((await driver('POST', '/trips', body())).statusCode).toBe(403);
  expect((await t.staff('POST', '/trips', body())).statusCode).toBe(201);
  const unknown = { id: randomUUID(), ...input({ assigneeId: randomUUID() }) };
  expect((await t.staff('POST', '/trips', unknown)).statusCode).toBe(400);
});

it('refuses what is no longer there when naming a trip, but keeps a vehicle retired since', async () => {
  const refused = [{ vehicleId: randomUUID() }, { regionIds: [randomUUID()] }, { name: ' ' }, { date: '2027-02-30' }];
  for (const change of refused) expect((await driver('POST', '/trips', { id: randomUUID(), ...input(change) })).statusCode).toBe(400);
  const values = { orgId: t.orgId, plate: '28C-00001', name: 'Xe thử', energyType: 'diesel' as const };
  const [vehicle] = await t.db.insert(vehicles).values(values).returning();
  const trip = await newTrip(driver, { vehicleId: vehicle!.id });
  await t.db.update(vehicles).set({ active: false }).where(eq(vehicles.id, vehicle!.id));
  const { version } = await read(driver, trip);
  expect((await driver('PUT', `/trips/${trip}`, { ...input({ vehicleId: vehicle!.id }), version })).statusCode).toBe(204);
});

it('does not overwrite a newer version', async () => {
  const trip = await newTrip(driver);
  const { version } = await read(driver, trip);
  expect((await t.staff('PUT', `/trips/${trip}`, { ...input({ name: 'Tên mới' }), version })).statusCode).toBe(204);
  const late = await driver('PUT', `/trips/${trip}`, { ...input({ name: 'Tên cũ' }), version });
  expect(late.json().error.code).toBe('VERSION_CONFLICT');
  expect((await driver('POST', `/trips/${trip}/cancel`, { version })).json().error.code).toBe('VERSION_CONFLICT');
  expect(await read(driver, trip)).toMatchObject({ name: 'Tên mới', assignee: { name: 'taixe' } });
});

it('returns every invoice when a trip is cancelled, and closes the trip', async () => {
  const trip = await newTrip(driver);
  await add(driver, trip, ['HD1', 'HD2', 'HD3']);
  const { version } = await read(driver, trip);
  expect((await driver('POST', `/trips/${trip}/cancel`, { version })).statusCode).toBe(204);
  for (const code of ['HD1', 'HD2', 'HD3']) expect(await statusOf(code)).toBe('waiting');
  expect((await driver('POST', `/trips/${trip}/invoices`, { items: [{ id: await idOf('HD1'), from: null }] })).json().error.code).toBe('INVALID_TRANSITION');
  expect((await driver('GET', '/trips')).json()).toMatchObject({ open: [], closed: [{ id: trip, status: 'cancelled' }] });
});

it('refuses invoices that are not waiting, in words', async () => {
  const trip = await newTrip(t.staff);
  await t.staff('POST', '/invoices/status', { ids: [await idOf('HD1')], status: 'cancelled', reason: 'Khách trả' });
  const unknown = await t.staff('POST', `/trips/${trip}/invoices`, { items: [{ id: randomUUID(), from: null }] });
  expect(unknown.json().refused[0].message).toBe('Không còn hóa đơn này.');
  expect((await add(t.staff, trip, ['HD1'])).refused[0]!.message).toBe('Tờ này đã hủy.');
});

it('protects invoices in a trip from being cancelled or changed elsewhere', async () => {
  const trip = await newTrip(driver, { name: 'Chuyến A' });
  await add(driver, trip, ['HD1']);
  const body = { ids: [await idOf('HD1')], status: 'not_needed', reason: '' };
  expect((await t.staff('POST', '/invoices/status', body)).json()).toEqual({ changed: 0, skipped: 1 });
  const list = (await driver('GET', '/invoices?status=in_trip')).json();
  expect(list.items[0].trip).toEqual({ id: trip, name: 'Chuyến A', holder: 'taixe' });
});

it('creates an invoice by hand straight into a trip, or not at all', async () => {
  const trip = await newTrip(driver);
  const customerId = (await t.customerOf('KH1'))!.id;
  const body = (code: string, tripId: string) => ({ customerId, code, note: '', tripId });
  expect((await driver('POST', '/invoices', body('900', trip))).statusCode).toBe(201);
  expect(await codesIn(driver, trip)).toEqual(['HD000900']);
  const theirs = await newTrip(second);
  expect((await driver('POST', '/invoices', body('901', theirs))).statusCode).toBe(403);
  expect(await t.invoiceOf('HD000901')).toBeUndefined();
});

it('asks before an import takes an invoice out of a trip', async () => {
  const trip = await newTrip(driver, { name: 'Chuyến A' });
  await add(driver, trip, ['HD1', 'HD2']);
  const cancelled = [invoice('HD1', { status: 'Đã hủy' })];
  const [item] = await t.preview('invoices', cancelled);
  expect(item!.question!.text).toContain('đang ở chuyến "Chuyến A" của taixe');

  await t.run('invoices', cancelled, { HD1: false });
  expect(await statusOf('HD1')).toBe('in_trip');
  await t.run('invoices', cancelled, { HD1: true });
  expect(await statusOf('HD1')).toBe('cancelled');
  expect(await codesIn(driver, trip)).toEqual(['HD2']);
  expect((await read(driver, trip)).takenOut).toEqual([{ code: 'HD1', by: 'kho', to: null }]);
});

it('puts a corrected invoice in the place of the old one in its trip', async () => {
  const trip = await newTrip(driver);
  await add(driver, trip, ['HD1']);
  await t.run('invoices', [invoice('HD1.01')], { 'HD1.01': true });
  expect(await codesIn(driver, trip)).toEqual(['HD1.01']);
  expect([await statusOf('HD1'), await statusOf('HD1.01')]).toEqual(['cancelled', 'in_trip']);
});

it('does not let a driver change the trip of another through a file', async () => {
  const trip = await newTrip(second, { name: 'Chuyến của Toàn' });
  await add(second, trip, ['HD1', 'HD2']);
  const rows = [invoice('HD1', { status: 'Đã hủy' }), invoice('HD2.01')];
  const { items } = (await driver('POST', '/imports/invoices/preview', { rows })).json();
  expect(items.map((item: { question: unknown; warnings: string[] }) => [item.question, item.warnings.includes('not-changed')])).toEqual([[null, true], [null, true]]);
  const sent = await driver('POST', '/imports/invoices', { rows, fileName: 'a.xlsx', answers: { HD1: true, 'HD2.01': true } });
  expect(sent.statusCode, sent.body).toBe(201);
  expect(await codesIn(second, trip)).toEqual(['HD1', 'HD2']);
});

it('keeps only the last of several corrections in the trip', async () => {
  const trip = await newTrip(driver);
  await add(driver, trip, ['HD1']);
  await t.run('invoices', [invoice('HD1.01'), invoice('HD1.02')], { 'HD1.01': true, 'HD1.02': true });
  expect(await codesIn(driver, trip)).toEqual(['HD1.02']);
  expect([await statusOf('HD1'), await statusOf('HD1.01'), await statusOf('HD1.02')]).toEqual(['cancelled', 'cancelled', 'in_trip']);
});

it('swaps an invoice that was cancelled and corrected in the same file', async () => {
  const trip = await newTrip(driver);
  await add(driver, trip, ['HD1']);
  const rows = [invoice('HD1', { status: 'Đã hủy' }), invoice('HD1.01')];
  expect((await t.preview('invoices', rows))[0]!.question!.text).toContain('thay bằng HD1.01');
  await t.run('invoices', rows, { HD1: true });
  expect(await codesIn(driver, trip)).toEqual(['HD1.01']);
  expect(await statusOf('HD1')).toBe('cancelled');
});

it('keeps what was changed when the form for a new trip is sent again', async () => {
  const id = randomUUID();
  await driver('POST', '/trips', { ...input({ name: 'Lần đầu' }), id });
  expect((await driver('POST', '/trips', { ...input({ name: 'Đã sửa' }), id })).statusCode).toBe(201);
  expect(await read(driver, id)).toMatchObject({ name: 'Đã sửa' });
  await add(driver, id, ['HD1']);
  expect((await driver('POST', '/trips', { ...input({ name: 'Muộn' }), id })).json().error.code).toBe('DUPLICATE');
});

it('forgets the notice once an invoice is put back', async () => {
  const trip = await newTrip(driver);
  await add(driver, trip, ['HD1']);
  await t.staff('POST', `/trips/${trip}/invoices/remove`, { ids: [await idOf('HD1')] });
  expect((await read(driver, trip)).takenOut).toHaveLength(1);
  await add(t.staff, trip, ['HD1']);
  expect((await read(driver, trip)).takenOut).toEqual([]);
});

it('tells the phone who lives where, what waits and who has the rest', async () => {
  const trip = await newTrip(second, { name: 'Chuyến của Toàn' });
  await add(second, trip, ['HD1']);
  const catalog: ScanCatalog = (await driver('GET', '/scan/catalog')).json();
  expect(catalog.points).toHaveLength(2);
  const find = (code: string) => catalog.invoices.find((entry) => entry.code === code)!;
  expect(find('HD2')).toMatchObject({ status: 'waiting', trip: null });
  expect(find('HD1').trip).toEqual({ id: trip, name: 'Chuyến của Toàn', holder: 'toan', status: 'draft', canTake: false });
});

it('saves the place from a scanned code, and takes it back when it was the wrong customer', async () => {
  const link = `${LINK}abc`;
  t.links[link] = { kind: 'found', location: { lat: 20.8, lng: 105.3 } };
  expect((await driver('POST', '/scan/open-link', { link })).json()).toEqual({ lat: 20.8, lng: 105.3 });
  expect((await driver('POST', '/scan/open-link', { link: `${LINK}khac` })).json().error.code).toBe('QR_UNRESOLVED');

  const customerId = (await t.customerOf('KH1'))!.id;
  const point = async () => (await t.detailOf('KH1')).points[0];
  const save = async (value: object) => {
    const { id, version } = await point();
    return driver('PUT', `/customers/${customerId}/points/${id}/location`, { version, value });
  };
  await save({ kind: 'coordinates', location: { lat: 21, lng: 105 }, source: 'typed' });
  expect((await save({ kind: 'link', link, scanned: true })).statusCode).toBe(204);
  expect(await point()).toMatchObject({ location: { lat: 20.8, lng: 105.3 }, mapsLink: link });
  expect((await save({ kind: 'previous' })).statusCode).toBe(204);
  expect(await point()).toMatchObject({ location: { lat: 21, lng: 105 }, mapsLink: null });
  expect((await save({ kind: 'previous' })).json().error.code).toBe('INVALID_TRANSITION');
});

it('takes back wrong scans without losing the link from KiotViet or reviving an older mistake', async () => {
  for (const name of ['sai1', 'sai2']) t.links[`${LINK}${name}`] = { kind: 'found', location: { lat: name === 'sai1' ? 20.1 : 20.2, lng: 105 } };
  const { id: customerId } = (await t.customerOf('KH1'))!;
  const [{ id: pointId }] = (await t.detailOf('KH1')).points;
  await t.db.update(deliveryPoints).set({ mapsLink: `${LINK}goc`, linkState: 'waiting' }).where(eq(deliveryPoints.id, pointId));
  const row = async () => (await t.db.select().from(deliveryPoints).where(eq(deliveryPoints.id, pointId)))[0]!;
  const save = async (value: object) => driver('PUT', `/customers/${customerId}/points/${pointId}/location`, { version: (await row()).version, value });
  for (const name of ['sai1', 'sai2']) {
    expect((await save({ kind: 'link', link: `${LINK}${name}`, scanned: true })).statusCode).toBe(204);
    expect((await save({ kind: 'previous' })).statusCode).toBe(204);
    expect(await row()).toMatchObject({ mapsLink: `${LINK}goc`, linkState: 'waiting' });
    expect((await t.detailOf('KH1')).points[0].location).toBeNull();
  }
});

it('writes down who moved what, without names of customers', async () => {
  await t.db.delete(auditLogs);
  const trip = await newTrip(driver);
  await add(driver, trip, ['HD1']);
  const entries = await t.db.select().from(auditLogs).where(eq(auditLogs.entityId, trip));
  expect(entries.map(({ action }) => action).sort()).toEqual(['add-invoices', 'create']);
  expect(JSON.stringify(entries)).not.toContain('Cửa hàng');
});

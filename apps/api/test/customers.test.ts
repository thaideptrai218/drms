import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { addDays, vietnamDate } from '@drms/shared';
import { customerLocations, invoices, organizations } from '../src/db/schema/index.ts';
import { createTestApp } from './test-app.ts';

type App = Awaited<ReturnType<typeof createTestApp>>;
let t: App;
let kho: Awaited<ReturnType<App['browser']>>;
let driver: typeof kho;
const LINK = 'https://maps.app.goo.gl/good';

beforeAll(async () => {
  t = await createTestApp({
    openLink: async (link) =>
      link === LINK ? { kind: 'found', location: { lat: 20.81, lng: 105.31 } } : { kind: link.includes('busy') ? 'unavailable' : 'unclear' },
  });
  [kho, driver] = [await t.browser('kho'), await t.browser('taixe')];
});
afterAll(() => t.close());

const fields = { code: '', name: 'Tạp hóa Mẫu', phone: '900 000 123', address: 'Số 1 đường Mẫu', ward: '', area: '', note: '' };
async function add(change: Partial<typeof fields> = {}) {
  const response = await kho('POST', '/customers', { ...fields, ...change });
  expect(response.statusCode, response.body).toBe(201);
  return read(response.json().id);
}
const read = async (id: string) => (await kho('GET', `/customers/${id}`)).json();
const place = (customer: Awaited<ReturnType<typeof read>>, value: object, version = customer.points[0].version) =>
  driver('PUT', `/customers/${customer.id}/points/${customer.points[0].id}/location`, { version, value });

it('finds a customer by code, phone with spaces, or name without accents', async () => {
  const { id } = await add({ code: 'kh777', name: 'Nhà sách Đức Thịnh', phone: '0900 777 001' });
  for (const typed of ['KH777', '0900 777', 'duc thinh', 'ĐỨC']) {
    const found = (await driver('GET', `/customers?search=${encodeURIComponent(typed)}`)).json();
    expect(found.items.map((item: { id: string }) => item.id), typed).toContain(id);
  }
  expect((await kho('GET', `/customers?search=${encodeURIComponent('%')}`)).json().total).toBe(0);
});

it('repairs the phone, refuses a used code and an old form', async () => {
  const customer = await add({ code: 'KH1' });
  expect(customer.phone).toBe('0900000123');
  expect((await kho('POST', '/customers', { ...fields, code: 'kh1' })).json().error.code).toBe('DUPLICATE');
  const change = { ...fields, code: 'KH1', name: 'Tên mới', version: customer.version };
  expect((await driver('PUT', `/customers/${customer.id}`, change)).statusCode).toBe(204);
  expect((await kho('PUT', `/customers/${customer.id}`, change)).json().error.code).toBe('VERSION_CONFLICT');
});

it('keeps every earlier location', async () => {
  const customer = await add();
  await place(customer, { kind: 'coordinates', location: { lat: 20.8, lng: 105.3 }, source: 'phone' });
  expect((await place(customer, { kind: 'link', link: LINK })).json().error.code).toBe('VERSION_CONFLICT');
  expect((await place(await read(customer.id), { kind: 'link', link: LINK })).statusCode).toBe(204);
  const after = await read(customer.id);
  expect(after.points[0]).toMatchObject({ location: { lat: 20.81, lng: 105.31 }, mapsLink: LINK, linkState: 'done' });
  const history = await t.db.select().from(customerLocations).where(eq(customerLocations.pointId, after.points[0].id));
  expect(history.map((row) => [row.source, row.replacedAt === null]).sort()).toEqual([['link', true], ['phone', false]]);
});

it('explains a link it cannot use', async () => {
  const customer = await add();
  expect((await place(customer, { kind: 'link', link: 'https://maps.app.goo.gl/shop' })).json().error.code).toBe('QR_UNRESOLVED');
  expect((await place(customer, { kind: 'link', link: 'https://maps.app.goo.gl/busy' })).json().error.code).toBe('PROVIDER_UNAVAILABLE');
  expect((await place(customer, { kind: 'use-link' })).json().error.code).toBe('INVALID_TRANSITION');
});

it('points out customers at the same spot and the distance from the depot', async () => {
  const admin = await t.browser('admin');
  await admin('POST', '/warehouses', { code: 'K', name: 'Kho', address: 'x', location: { lat: 20.5, lng: 105.5 }, active: true });
  const [one, two] = [await add({ name: 'Một' }), await add({ name: 'Hai' })];
  await place(one, { kind: 'coordinates', location: { lat: 20.5, lng: 105.6 }, source: 'typed' });
  await place(two, { kind: 'coordinates', location: { lat: 20.50005, lng: 105.6 }, source: 'typed' });
  const seen = await read(one.id);
  expect(seen.samePlace).toEqual([{ id: two.id, name: 'Hai' }]);
  expect(seen.points[0].fromDepotM).toBeGreaterThan(10_000);
  expect(seen.points[0].fromDepotM).toBeLessThan(10_800);
});

it('stores, serves and removes a photo, and refuses anything else', async () => {
  const customer = await add();
  const send = async (payload: Buffer, type = 'image/jpeg') => driver('PUT', `/customers/${customer.id}/photo`, payload, { 'content-type': type });
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(1_000, 7)]);
  expect((await send(Buffer.from('<svg onload=alert(1)>'))).statusCode).toBe(400);
  expect((await send(Buffer.alloc(300_000, 1))).statusCode).toBe(400);
  expect((await send(jpeg, 'image/png')).statusCode).toBe(400);
  expect((await send(jpeg)).statusCode).toBe(204);
  const photo = await kho('GET', `/customers/${customer.id}/photo`);
  expect([photo.headers['content-type'], photo.rawPayload.equals(jpeg)]).toEqual(['image/jpeg', true]);
  expect((await read(customer.id)).photo).toMatch(/^\d+$/);
  await driver('DELETE', `/customers/${customer.id}/photo`);
  expect((await read(customer.id)).photo).toBeNull();
});

it('creates an invoice by hand once, for today', async () => {
  const customer = await add();
  const body = { customerId: customer.id, code: '542', note: 'Giao sáng' };
  const { id } = (await driver('POST', '/invoices', body)).json();
  expect((await kho('GET', `/invoices/${id}`)).json()).toMatchObject({
    code: 'HD000542',
    date: vietnamDate(new Date()),
    status: 'waiting',
    recipient: { name: fields.name, phone: '0900000123' },
  });
  expect((await driver('POST', '/invoices', body)).json().error.code).toBe('DUPLICATE');
  const archive = await kho('PUT', `/customers/${customer.id}/active`, { version: customer.version, active: false });
  expect(archive.json().error.code).toBe('INVALID_TRANSITION');
});

it('hides old invoices until asked and says how many there are', async () => {
  const customer = await add({ name: 'Khách tồn đọng' });
  for (const code of ['OLD1', 'OLD2']) await kho('POST', '/invoices', { customerId: customer.id, code, note: '' });
  await t.db.update(invoices).set({ date: addDays(vietnamDate(new Date()), -30) }).where(eq(invoices.code, 'OLD1'));
  const codes = (list: { items: { code: string }[] }) => list.items.map((item) => item.code).filter((code) => code.startsWith('OLD'));
  const recent = (await kho('GET', '/invoices')).json();
  expect([codes(recent), recent.older]).toEqual([['OLD2'], 1]);
  expect(codes((await kho('GET', '/invoices?all=true')).json())).toEqual(['OLD2', 'OLD1']);
  expect(codes((await kho('GET', '/invoices?search=old1')).json())).toEqual(['OLD1']);
  expect((await kho('GET', '/invoices?search=ton%20dong')).json().total).toBe(2);
});

it('marks several invoices as not needed, but never one that is on the road', async () => {
  const customer = await add();
  const ids: string[] = [];
  for (const code of ['N1', 'N2', 'N3']) ids.push((await kho('POST', '/invoices', { customerId: customer.id, code, note: '' })).json().id);
  await t.db.update(invoices).set({ status: 'in_trip' }).where(eq(invoices.code, 'N3'));
  const change = (status: string, reason = '') => kho('POST', '/invoices/status', { ids, status, reason });
  expect((await change('not_needed')).json()).toEqual({ changed: 2, skipped: 1 });
  expect((await change('waiting')).json()).toEqual({ changed: 2, skipped: 1 });
  expect((await change('cancelled')).statusCode).toBe(400);
  expect((await driver('POST', '/invoices/status', { ids, status: 'not_needed', reason: '' })).statusCode).toBe(403);
});

it('hides customers and invoices of another organization', async () => {
  const [other] = await t.db.insert(organizations).values({ name: 'Kho khác' }).returning();
  await t.addUser('nguoila', 'admin', other!.id);
  const stranger = await t.browser('nguoila');
  const customer = await add();
  const { id } = (await kho('POST', '/invoices', { customerId: customer.id, code: 'ORG', note: '' })).json();
  for (const path of [`/customers/${customer.id}`, `/customers/${customer.id}/photo`, `/invoices/${id}`]) {
    expect((await stranger('GET', path)).statusCode, path).toBe(404);
  }
  expect((await stranger('POST', '/invoices', { customerId: customer.id, code: 'X', note: '' })).statusCode).toBe(404);
  expect((await stranger('GET', '/customers')).json().total).toBe(0);
  expect((await stranger('POST', '/invoices/status', { ids: [id], status: 'not_needed', reason: '' })).json().changed).toBe(0);
});

it('adds a customer once when the same form is sent again', async () => {
  const body = { id: '7f0c1a52-9d52-4c55-8f0e-3b1f6a1f2c11', code: '', name: 'Gửi hai lần', phone: '', address: '', ward: '', area: '', note: '' };
  const first = (await kho('POST', '/customers', body)).json();
  expect((await kho('POST', '/customers', body)).json().id).toBe(first.id);
  expect((await kho('GET', '/customers?search=gui hai lan')).json().total).toBe(1);
});

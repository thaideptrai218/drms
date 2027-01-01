import type { Region, Warehouse } from '@drms/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { auditLogs, organizations, vehicles } from '../src/db/schema/index.ts';
import { createTestApp } from './test-app.ts';

let t: Awaited<ReturnType<typeof createTestApp>>;
let admin: Awaited<ReturnType<typeof t.browser>>;
beforeAll(async () => {
  t = await createTestApp();
  admin = await t.browser('admin');
});
afterAll(() => t.close());

const warehouse = { code: 'kho1', name: 'Kho chính', address: 'Số 1, đường Thử', location: null, active: true };
const vehicle = {
  plate: '28c-000.01',
  name: 'Xe tải nhỏ',
  energyType: 'diesel',
  consumptionPer100Km: null,
  energyPriceVnd: null,
  payloadKg: null,
  weightKg: null,
  lengthM: null,
  widthM: null,
  heightM: null,
  active: true,
};

it('keeps exactly one warehouse in use', async () => {
  const first = (await admin('POST', '/warehouses', warehouse)).json() as Warehouse;
  expect(first).toMatchObject({ code: 'KHO1', location: null, active: true });
  const location = { lat: 20.8, lng: 105.3 };
  const second = (await admin('POST', '/warehouses', { ...warehouse, code: 'KHO2', location })).json() as Warehouse;
  expect(second.location).toEqual(location);
  const inUse = async () =>
    ((await admin('GET', '/warehouses')).json() as Warehouse[]).filter((w) => w.active).map((w) => w.code);
  expect(await inUse()).toEqual(['KHO2']);
  const stale = await admin('PUT', `/warehouses/${first.id}`, { ...warehouse, version: first.version });
  expect(stale.json().error.code).toBe('VERSION_CONFLICT');
  await admin('PUT', `/warehouses/${first.id}`, { ...warehouse, version: 2 });
  expect(await inUse()).toEqual(['KHO1']);

  const duplicate = await admin('PUT', `/warehouses/${second.id}`, { ...warehouse, version: 2 });
  expect(duplicate.statusCode).toBe(409);
  // The refused change must not have switched the other warehouse off.
  expect(await inUse()).toEqual(['KHO1']);

  const none = await admin('PUT', `/warehouses/${first.id}`, { ...warehouse, active: false, version: 3 });
  expect(none.json().error.code).toBe('INVALID_TRANSITION');
  expect(await inUse()).toEqual(['KHO1']);
});

it.each([{ lat: 91, lng: 105 }, { lat: 20.8 }, { lat: '20.8', lng: 105 }])('refuses the location %j', async (location) => {
  expect((await admin('POST', '/warehouses', { ...warehouse, code: 'X', location })).statusCode).toBe(400);
});

it('saves a vehicle with unknown numbers left empty', async () => {
  const created = (await admin('POST', '/vehicles', vehicle)).json();
  expect(created).toMatchObject({ plate: '28C-000.01', consumptionPer100Km: null, energyPriceVnd: null });
  const update = { ...vehicle, version: 1, consumptionPer100Km: 9.5, energyPriceVnd: 20_000 };
  const saved = (await admin('PUT', `/vehicles/${created.id}`, update)).json();
  expect(saved).toMatchObject({ consumptionPer100Km: 9.5, energyPriceVnd: 20_000 });
  expect((await admin('POST', '/vehicles', vehicle)).statusCode).toBe(409);
  expect((await admin('POST', '/vehicles', { ...vehicle, plate: 'B', consumptionPer100Km: 0 })).statusCode).toBe(400);
});

it('matches region names regardless of accents, case and spacing', async () => {
  const create = (name: string, aliases: string[] = []) => admin('POST', '/regions', { name, aliases, active: true });
  const region = (await create('Tân Lạc', ['Huyện Tân Lạc', 'TAN  LAC', 'huyện tân lạc'])).json() as Region;
  expect(region.aliases).toEqual(['Huyện Tân Lạc']);

  const taken = await create('Lạc Sơn', ['huyen tan lac']);
  expect(taken.statusCode).toBe(409);
  const names = async () => ((await admin('GET', '/regions')).json() as Region[]).map((r) => r.name);
  expect(await names()).toEqual(['Tân Lạc']);

  const renamed = await admin('PUT', `/regions/${region.id}`, { name: 'Huyện Tân Lạc', aliases: ['Tân Lạc'], active: true, version: 1 });
  expect(renamed.json()).toMatchObject({ name: 'Huyện Tân Lạc', aliases: ['Tân Lạc'] });
});

it('never touches records of another organization', async () => {
  const [other] = await t.db.insert(organizations).values({ name: 'Nơi khác' }).returning();
  const [theirs] = await t.db
    .insert(vehicles)
    .values({ orgId: other!.id, plate: '99A', name: 'Xe lạ', energyType: 'petrol' })
    .returning();
  expect((await admin('GET', '/vehicles')).body).not.toContain('Xe lạ');
  expect((await admin('PUT', `/vehicles/${theirs!.id}`, { ...vehicle, version: 1 })).statusCode).toBe(404);
  // The same plate in two organizations is not a conflict.
  expect((await admin('POST', '/vehicles', { ...vehicle, plate: '99A' })).statusCode).toBe(201);
});

it('records which fields changed but not an address', async () => {
  const secret = 'Ngõ 99 đường Bí Mật';
  const created = (await admin('POST', '/warehouses', { ...warehouse, code: 'AUDIT' })).json() as Warehouse;
  await admin('PUT', `/warehouses/${created.id}`, { ...warehouse, code: 'AUDIT', address: secret, version: 1 });
  const logs = await t.db.select().from(auditLogs).where(eq(auditLogs.entityId, created.id));
  expect(logs.find((log) => log.action === 'update')).toMatchObject({
    actorId: t.users.admin.id,
    detail: { fields: ['address'] },
  });
  expect(JSON.stringify(logs)).not.toContain(secret);
});

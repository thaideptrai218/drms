import { randomUUID } from 'node:crypto';
import { addDays, type Coordinates, distanceM, sketchOrder, vietnamDate } from '@drms/shared';
import { eq } from 'drizzle-orm';
import { createUser } from '../src/auth/user-accounts.ts';
import { customerLocations, users } from '../src/db/schema/index.ts';
import type { RoutingProvider } from '../src/routing/routing-provider.ts';
import { createVietmapRoutes } from '../src/routing/vietmap-routes-provider.ts';
import { DEMO_INVOICES, DEMO_REGIONS, DEMO_SHOPS } from './demo-data.ts';
import { createImportKit, customer, invoice } from './import-kit.ts';
import { PASSWORD } from './test-app.ts';

/**
 * The real API on an in-memory database that looks like a busy day at the warehouse, to look at the
 * screens by hand. Names and phone numbers are invented. Everything is gone when the process ends.
 * Every account has the password of the tests: admin, kho, tuan, lan.
 */
/** Stands in for the road service: roads a third longer than a straight line, at 35 km an hour. */
const drive = (path: Coordinates[]) =>
  path.slice(1).map((point, i) => {
    const km = (distanceM(path[i]!, point) / 1_000) * 1.35;
    return { km, minutes: (km / 35) * 60, line: '' };
  });
const pretend: RoutingProvider = {
  maxPoints: 25,
  order: async (start, points, end) => {
    const sequence = sketchOrder(start, points, end);
    return { sequence, legs: drive([start, ...sequence.map((i) => points[i]!), end]) };
  },
  measure: async (path) => drive(path),
};
/** With a VIETMAP key in the environment the roads are real. The shops are invented all the same. */
const key = process.env.VIETMAP_API_KEY;
const routing = key ? createVietmapRoutes({ key, spend: async () => undefined }) : pretend;
const t = await createImportKit(routing, process.env.WEB_ORIGIN ?? 'http://localhost:3100');
const today = vietnamDate(new Date());

const author = { id: null, orgId: t.orgId };
const addDriver = (username: string, name: string) =>
  t.db.transaction((tx) => createUser(tx, author, { username, name, role: 'driver', password: PASSWORD }));
await addDriver('tuan', 'Nguyễn Văn Tuấn');
await addDriver('lan', 'Bùi Thị Lan');
for (const [username, name] of [['admin', 'Trần Minh Đức'], ['kho', 'Hoàng Thu Hà'], ['taixe', 'Quách Văn Hùng']] as const) {
  await t.db.update(users).set({ name }).where(eq(users.username, username));
}
const admin = await t.browser('admin');

/** Stops at the first refusal, so that a changed rule does not leave half a day behind. */
async function send(who: typeof admin, method: 'POST' | 'PUT', path: string, body: object) {
  const response = await who(method, path, body);
  if (response.statusCode >= 300) throw new Error(`${method} ${path}: ${response.body}`);
  return response.body ? response.json() : undefined;
}

await send(admin, 'POST', '/warehouses', { code: 'K1', name: 'Kho Hòa Bình', address: 'Đường Trần Hưng Đạo, TP Hòa Bình', location: { lat: 20.8172, lng: 105.3376 }, active: true });
const size = { lengthM: 4.3, widthM: 1.8, heightM: 2.6, active: true };
await send(admin, 'POST', '/vehicles', { ...size, plate: '28C-012.34', name: 'Xe tải Hyundai 1,5 tấn', energyType: 'diesel', consumptionPer100Km: 11, energyPriceVnd: 20_500, payloadKg: 1_500, weightKg: 2_300 });
await send(admin, 'POST', '/vehicles', { ...size, plate: '28C-056.78', name: 'Xe tải Kia 1 tấn', energyType: 'petrol', consumptionPer100Km: null, energyPriceVnd: null, payloadKg: 990, weightKg: null });
for (const region of DEMO_REGIONS) await send(admin, 'POST', '/regions', { ...region, active: true });
const regions: { id: string; name: string }[] = (await admin('GET', '/regions')).json();
const vehicles: { id: string }[] = (await admin('GET', '/vehicles')).json();
await send(admin, 'POST', '/calendar', { date: addDays(today, 3), regionId: null, kind: 'off', note: 'Kiểm kho cuối kỳ' });
await send(admin, 'POST', '/calendar', { date: addDays(today, 5), regionId: regions[0]!.id, kind: 'extra', note: 'Chợ phiên' });

const codeOf = (i: number) => `KH${String(i + 1).padStart(6, '0')}`;
await t.run('customers', DEMO_SHOPS.map(({ name, address, region, note }, i) => customer(codeOf(i), { name, address, region, note: note ?? '', phone: `09000001${String(i).padStart(2, '0')}` })));
for (const [i, { at }] of DEMO_SHOPS.entries()) {
  if (!at) continue;
  await t.db.insert(customerLocations).values({ orgId: t.orgId, pointId: (await t.detailOf(codeOf(i))).points[0].id, lat: at[0], lng: at[1], source: 'typed' });
}
const numberOf = (i: number) => `HD0${24_101 + i}`;
await t.run('invoices', DEMO_INVOICES.map(([shop, note], i) => {
  const { name, address, region } = DEMO_SHOPS[shop]!;
  return invoice(numberOf(i), { customerCode: codeOf(shop), name, address, region, phone: `09000001${String(shop).padStart(2, '0')}`, note, date: addDays(today, i < 6 ? -2 : -1) });
}));
const invoiceId = async (i: number) => (await t.invoiceOf(numberOf(i)))!.id;

async function newTrip(who: typeof admin, name: string, date: string, region: number, numbers: number[], routed = true) {
  const id = randomUUID();
  await send(who, 'POST', '/trips', { id, name, date, regionIds: [regions[region]!.id], vehicleId: vehicles[0]!.id });
  await send(who, 'POST', `/trips/${id}/invoices`, { items: await Promise.all(numbers.map(async (i) => ({ id: await invoiceId(i), from: null }))) });
  if (!routed) return id;
  const { version, items } = (await who('GET', `/trips/${id}`)).json() as { version: number; items: { pointId: string }[] };
  await send(who, 'PUT', `/trips/${id}/route`, { version, order: [...new Set(items.map(({ pointId }) => pointId))], source: 'manual' });
  return id;
}
async function start(who: typeof admin, id: string) {
  await send(who, 'POST', `/trips/${id}/start`, { version: (await who('GET', `/trips/${id}`)).json().version });
}
let minute = 0;
async function result(who: typeof admin, trip: string, i: number, outcome: string, reason: string | null = null, date: string | null = null) {
  const at = new Date(Date.now() - 3_600_000 + (minute += 7) * 60_000).toISOString();
  await send(who, 'POST', `/trips/${trip}/events`, { id: randomUUID(), invoiceId: await invoiceId(i), outcome, reason, date, replaces: null, at, gps: null, gpsProblem: 'unavailable' });
}

const [tuan, lan] = [await t.browser('tuan'), await t.browser('lan')];
const past = await newTrip(tuan, 'Trả hàng Cao Phong', addDays(today, -1), 1, [0, 1, 2, 3, 4, 5]);
await start(tuan, past);
for (const i of [0, 1, 2]) await result(tuan, past, i, 'delivered');
await result(tuan, past, 3, 'failed', 'absent');
await result(tuan, past, 4, 'rescheduled', 'other_day', addDays(today, 1));
await result(tuan, past, 5, 'failed', 'no_access');
await send(tuan, 'POST', `/trips/${past}/complete`, { open: [] });
// The phone says one thing and then another about the same paper, so the office has to decide.
await result(tuan, past, 2, 'failed', 'refused');

const running = await newTrip(lan, 'Trả hàng Tân Lạc, Lạc Sơn', today, 2, [6, 7, 8, 9, 10, 11, 12]);
await start(lan, running);
await result(lan, running, 6, 'delivered');
await result(lan, running, 7, 'delivered');
await result(lan, running, 8, 'failed', 'no_answer');
await newTrip(tuan, 'Trả hàng Mai Châu', addDays(today, 1), 0, [13, 14, 15, 16, 17, 18]);
await newTrip(t.staff, 'Trả hàng Kim Bôi và Lương Sơn cuối tuần', addDays(today, 1), 3, [19, 20, 21, 22], false);

await t.app.listen({ port: Number(process.env.PORT ?? 4100), host: '127.0.0.1' });
console.log('Ready');

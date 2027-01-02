import { randomUUID } from 'node:crypto';
import type { Role } from '@drms/shared';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { type Actor, type Tx, withActor } from '../src/auth/with-actor.ts';
import { APP_ROLE } from '../src/db/app-role.ts';
import { accounts, auditLogs, customers, deliveryEvents, invoices, organizations, trips, users, vehicles } from '../src/db/schema/index.ts';
import { createImportKit, customer, invoice } from './import-kit.ts';

type Kit = Awaited<ReturnType<typeof createImportKit>>;
let t: Kit;
let people: Record<Role, Actor>;
let stranger: Actor;
let trip: string;
let invoiceId: string;

beforeAll(async () => {
  t = await createImportKit();
  const rows = await t.db.select().from(users);
  people = Object.fromEntries(rows.map(({ id, orgId, role, name, username }) => [role, { id, orgId, role, name, username }])) as typeof people;
  const [org] = await t.db.insert(organizations).values({ name: 'Kho khác' }).returning();
  const [other] = await t.db.insert(users).values({ orgId: org!.id, name: 'Người lạ', username: 'nguoi.la', role: 'admin', email: 'la@users.invalid' }).returning();
  stranger = { id: other!.id, orgId: org!.id, role: 'admin', name: 'Người lạ', username: 'nguoi.la' };
  await t.run('customers', [customer('KH1')]);
  await t.run('invoices', [invoice('HD1')]);
  invoiceId = (await t.invoiceOf('HD1'))!.id;
  trip = randomUUID();
  const { id, orgId } = people.admin;
  await t.db.insert(trips).values({ id: trip, orgId, name: 'Của quản trị', date: '2027-01-03', assigneeId: id, createdBy: id });
});
afterAll(() => t.close());

const as = <T>(actor: Actor, run: (tx: Tx) => Promise<T>) => withActor(t.db, actor, run);
/** The database itself says no; Drizzle keeps its words in the cause. */
const refused = (work: Promise<unknown>) =>
  expect(work.catch((error: Error) => Promise.reject(error.cause))).rejects.toThrow(/row-level security|permission denied/);
const event = (actor: Actor) => ({
  ...{ id: randomUUID(), orgId: actor.orgId, tripId: trip, invoiceId, actorId: actor.id },
  ...{ outcome: 'delivered' as const, verdict: 'applied' as const, deviceAt: new Date() },
});

it('is switched on for every table', async () => {
  const open = sql`select relname from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and not relrowsecurity`;
  expect(await t.db.execute(open)).toMatchObject({ rows: [] });
});

it('shows nothing when no person was named', async () => {
  const count = await t.db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('role', ${APP_ROLE}, true)`);
    return [await tx.$count(customers), await tx.$count(users), await tx.$count(trips)];
  });
  expect(count).toEqual([0, 0, 0]);
  // And the connection is the owner's again afterwards.
  expect(await t.db.$count(customers)).toBe(1);
});

it('keeps organizations apart even when a query forgets to ask', async () => {
  expect(await as(stranger, (tx) => tx.select({ name: users.name }).from(users))).toEqual([{ name: 'Người lạ' }]);
  expect(await as(stranger, (tx) => tx.$count(invoices))).toBe(0);
  expect(await as(stranger, (tx) => tx.update(customers).set({ name: 'x' }).returning())).toEqual([]);
  await refused(as(stranger, (tx) => tx.insert(vehicles).values({ orgId: people.admin.orgId, plate: '28A-1', name: 'Xe', energyType: 'diesel' })));
  await refused(as(stranger, (tx) => tx.insert(deliveryEvents).values({ ...event(stranger), orgId: people.admin.orgId })));
});

it('lets a driver touch only what is theirs', async () => {
  const { driver, admin } = people;
  expect(await as(driver, (tx) => tx.update(trips).set({ name: 'x' }).where(eq(trips.id, trip)).returning())).toEqual([]);
  expect(await as(driver, (tx) => tx.update(users).set({ role: 'admin' }).returning())).toEqual([]);
  expect(await as(driver, (tx) => tx.select().from(accounts))).toEqual([]);
  await refused(as(driver, (tx) => tx.insert(deliveryEvents).values(event(driver))));
  await refused(as(driver, (tx) => tx.insert(deliveryEvents).values({ ...event(driver), actorId: admin.id })));
  await refused(as(driver, (tx) => tx.insert(deliveryEvents).values({ ...event(driver), office: true, why: 'x' })));
});

it('lets nobody rewrite history', async () => {
  const { admin } = people;
  await as(admin, (tx) => tx.insert(deliveryEvents).values(event(admin)));
  await refused(as(admin, (tx) => tx.update(deliveryEvents).set({ outcome: 'failed' })));
  await refused(as(admin, (tx) => tx.delete(deliveryEvents)));
  await refused(as(admin, (tx) => tx.delete(auditLogs)));
  await refused(as(admin, (tx) => tx.update(organizations).set({ name: 'x' })));
});

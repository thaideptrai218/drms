import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Actor } from '../src/auth/with-actor.ts';
import { connectPostgres, type DbHandle } from '../src/db/client.ts';
import { customers, deliveryPoints, invoices, organizations, tripInvoices, users } from '../src/db/schema/index.ts';
import { addInvoices } from '../src/trips/trip-invoices.ts';
import { createTrip } from '../src/trips/trips.ts';

/**
 * The in-memory database has a single connection, so only a real server can show two people taking
 * the same invoice at the same moment. CI starts one; elsewhere this is skipped.
 */
const url = process.env.TEST_POSTGRES_URL;

it.skipIf(url)('needs TEST_POSTGRES_URL', () => undefined);

it.runIf(url)('gives an invoice to exactly one of many people who take it at once', { timeout: 60_000 }, async () => {
  const [org] = await db.db.insert(organizations).values({ name: 'Kho thử' }).returning();
  const orgId = org!.id;
  const people = await Promise.all(
    Array.from({ length: 5 }, async (_, n): Promise<Actor> => {
      const username = `nguoi${n}-${orgId}`;
      const [row] = await db.db.insert(users).values({ orgId, username, name: `Người ${n}`, email: `${username}@users.invalid`, role: 'driver' }).returning();
      return { id: row!.id, orgId, role: 'driver', name: row!.name, username };
    }),
  );
  const [customer] = await db.db.insert(customers).values({ orgId, name: 'Khách', phone: '', address: '', note: '', searchKey: 'khach' }).returning();
  const [point] = await db.db.insert(deliveryPoints).values({ orgId, customerId: customer!.id }).returning();
  const tripOf = await Promise.all(
    people.map((actor) =>
      db.db.transaction((tx) => createTrip(tx, actor, { id: randomUUID(), name: `Chuyến ${actor.name}`, date: '2027-01-03', regionIds: [], vehicleId: null })),
    ),
  );

  for (let round = 0; round < 10; round += 1) {
    const values = { orgId, code: `HD${round}`, customerId: customer!.id, pointId: point!.id, date: '2027-01-02', note: '', source: 'manual' as const };
    const [invoice] = await db.db.insert(invoices).values(values).returning();
    const results = await Promise.all(
      people.map((actor, n) => db.db.transaction((tx) => addInvoices(tx, actor, tripOf[n]!, [{ id: invoice!.id, from: null }]))),
    );
    const winner = results.findIndex(({ added }) => added.length === 1);
    expect(results.filter(({ added }) => added.length === 1)).toHaveLength(1);
    for (const { refused } of results.filter(({ added }) => !added.length)) {
      expect(refused[0]!.message).toBe(`Người ${winner} vừa lấy vào chuyến Chuyến Người ${winner}.`);
    }
    expect(await db.db.$count(tripInvoices, eq(tripInvoices.invoiceId, invoice!.id))).toBe(1);
  }
});

let db: DbHandle;
beforeAll(async () => {
  if (!url) return;
  db = connectPostgres(url, () => undefined);
  await db.migrate();
});
afterAll(() => db?.close());

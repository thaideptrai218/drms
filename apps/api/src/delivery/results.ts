import type { EventHistory, FailReason, InvoiceResult, Results } from '@drms/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { deliveryEvents, invoices, trips, users } from '../db/schema/index.ts';
import { ApiError } from '../http/api-error.ts';

type EventRow = typeof deliveryEvents.$inferSelect;

export const toResult = ({ id, outcome, reason, date, deviceAt }: EventRow): InvoiceResult => ({ eventId: id, outcome, reason, date, at: deviceAt.toISOString() });

/** What counts now, by invoice: always worked out from the events, never stored a second time. */
export async function readResults(tx: Tx, tripId: string): Promise<Results> {
  const rows = await tx
    .select()
    .from(deliveryEvents)
    .where(and(eq(deliveryEvents.tripId, tripId), eq(deliveryEvents.verdict, 'applied')))
    .orderBy(asc(deliveryEvents.seq));
  // Later rows replace earlier ones.
  return Object.fromEntries(rows.map((row) => [row.invoiceId, toResult(row)]));
}

/** How often nobody took these invoices and why the last time, and how often they were postponed. Counts trips: trying twice on one trip is one failure. */
export async function countAttempts(tx: Tx, invoiceIds: string[]) {
  const rows = invoiceIds.length
    ? await tx
        .select()
        .from(deliveryEvents)
        .where(and(inArray(deliveryEvents.invoiceId, invoiceIds), eq(deliveryEvents.verdict, 'applied')))
        .orderBy(asc(deliveryEvents.seq))
    : [];
  const last = new Map(rows.map((row) => [`${row.invoiceId} ${row.tripId}`, row]));
  const attempts = new Map<string, { failed: { times: number; reason: FailReason } | null; postponed: number }>();
  for (const { invoiceId, outcome, reason } of last.values()) {
    const { failed, postponed } = attempts.get(invoiceId) ?? { failed: null, postponed: 0 };
    attempts.set(invoiceId, {
      failed: reason ? { times: (failed?.times ?? 0) + 1, reason } : failed,
      postponed: postponed + (outcome === 'postponed' ? 1 : 0),
    });
  }
  return attempts;
}

/** Everything that was ever reported about these invoices, oldest first. */
export async function readHistory(tx: Tx, invoiceIds: string[]): Promise<Map<string, EventHistory[]>> {
  const rows = invoiceIds.length
    ? await tx
        .select({ event: deliveryEvents, trip: trips.name, by: users.name })
        .from(deliveryEvents)
        .innerJoin(trips, eq(trips.id, deliveryEvents.tripId))
        .innerJoin(users, eq(users.id, deliveryEvents.actorId))
        .where(inArray(deliveryEvents.invoiceId, invoiceIds))
        .orderBy(asc(deliveryEvents.seq))
    : [];
  const history = new Map<string, EventHistory[]>();
  for (const { event, trip, by } of rows) {
    const { id, outcome, reason, date, verdict, office, why, lat, deviceAt, receivedAt } = event;
    const line = { id, outcome, reason, date, verdict, trip: { id: event.tripId, name: trip }, by, office, why, at: deviceAt.toISOString(), receivedAt: receivedAt.toISOString(), hasGps: lat !== null };
    history.set(event.invoiceId, [...(history.get(event.invoiceId) ?? []), line]);
  }
  return history;
}

export async function readInvoiceHistory(tx: Tx, actor: Actor, id: string) {
  const known = await tx.$count(invoices, and(eq(invoices.orgId, actor.orgId), eq(invoices.id, id)));
  if (!known) throw new ApiError('NOT_FOUND', 'Không tìm thấy hóa đơn này.');
  return (await readHistory(tx, [id])).get(id) ?? [];
}

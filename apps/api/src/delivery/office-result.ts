import { randomUUID } from 'node:crypto';
import type { OfficeResult, Review } from '@drms/shared';
import { and, asc, desc, eq, inArray, max } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { takeTurns } from '../db/save-guard.ts';
import { customers, deliveryEvents, invoices, tripInvoices } from '../db/schema/index.ts';
import { writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import { findTrip, isNotStarted } from '../trips/trip-access.ts';
import { findHolders, takeOut, touchTrips } from '../trips/trip-invoices.ts';
import { statusAfter } from './record-event.ts';
import { readHistory } from './results.ts';

/**
 * An admin says what really happened: to settle a contradiction, for a phone that was lost, or to
 * correct a trip that is over. It is one more event, so what was reported before stays readable.
 */
export async function recordOfficeResult(tx: Tx, actor: Actor, tripId: string, { invoiceId, outcome, reason, date, why }: OfficeResult) {
  await takeTurns(tx, actor.orgId);
  const { trip } = await findTrip(tx, actor, tripId);
  if (isNotStarted(trip.status) || trip.status === 'cancelled') throw new ApiError('INVALID_TRANSITION', 'Chuyến này chưa đi nên chưa có kết quả.');
  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.orgId, actor.orgId), eq(invoices.id, invoiceId)))
    .for('no key update');
  // The newest stay counts: it may have been taken out and put back.
  const [stay] = await tx
    .select()
    .from(tripInvoices)
    .where(and(eq(tripInvoices.tripId, tripId), eq(tripInvoices.invoiceId, invoiceId)))
    .orderBy(desc(tripInvoices.addedAt))
    .limit(1);
  if (!invoice || !stay) throw new ApiError('NOT_FOUND', 'Hóa đơn này không thuộc chuyến này.');

  const elsewhere = (await findHolders(tx, [invoiceId])).get(invoiceId);
  const other = elsewhere && elsewhere.trip.id !== tripId ? elsewhere.trip : undefined;
  const over = trip.status === 'done';
  const staysHere = outcome === 'delivered' || !over;
  if (staysHere && other) {
    if (other.status === 'done') throw new ApiError('INVALID_TRANSITION', `Tờ này đã giao ở chuyến ${other.name}. Sửa kết quả ở chuyến đó trước.`);
    if (!isNotStarted(other.status)) throw new ApiError('INVALID_TRANSITION', `Tờ này đang đi ở chuyến ${other.name}. Chờ chuyến đó kết thúc rồi sửa.`);
    await takeOut(tx, actor, other, [invoiceId]);
    await touchTrips(tx, [other.id]);
  }

  await tx.insert(deliveryEvents).values({
    id: randomUUID(),
    orgId: actor.orgId,
    tripId,
    invoiceId,
    actorId: actor.id,
    outcome,
    reason,
    date,
    verdict: 'applied',
    office: true,
    why,
    deviceAt: new Date(),
  });
  if (staysHere) {
    await tx.update(tripInvoices).set({ removedAt: null, removedBy: null, movedTo: null, returned: false }).where(eq(tripInvoices.id, stay.id));
    await tx.update(invoices).set({ status: statusAfter(outcome), needsReview: false, version: invoice.version + 1 }).where(eq(invoices.id, invoiceId));
  } else {
    // Back to waiting, unless somebody has already planned it into another trip.
    if (!stay.removedAt) await tx.update(tripInvoices).set({ removedAt: new Date(), removedBy: actor.id, returned: true }).where(eq(tripInvoices.id, stay.id));
    const status = other ? invoice.status : 'waiting';
    await tx.update(invoices).set({ status, deliverOn: date, needsReview: false, version: invoice.version + 1 }).where(eq(invoices.id, invoiceId));
  }
  await writeAudit(tx, actor, { action: 'office-result', entityType: 'invoice', entityId: invoiceId, detail: { tripId, outcome } });
}

const SETTLED_SHOWN = 50;

/** Invoices whose results contradict each other, or did, with everything that was said about them. */
export async function listReviews(tx: Tx, actor: Actor, state: 'open' | 'settled'): Promise<Review[]> {
  const settled = state === 'settled';
  const doubted = tx
    .select({ id: deliveryEvents.invoiceId, last: max(deliveryEvents.seq).as('last') })
    .from(deliveryEvents)
    .where(and(eq(deliveryEvents.orgId, actor.orgId), inArray(deliveryEvents.verdict, ['conflict', 'late'])))
    .groupBy(deliveryEvents.invoiceId)
    .as('doubted');
  const rows = await tx
    .select({ id: invoices.id, code: invoices.code, customer: customers.name })
    .from(invoices)
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .innerJoin(doubted, eq(doubted.id, invoices.id))
    .where(and(eq(invoices.orgId, actor.orgId), eq(invoices.needsReview, !settled)))
    .orderBy(settled ? desc(doubted.last) : asc(invoices.code))
    .limit(settled ? SETTLED_SHOWN : 1_000);
  const history = await readHistory(tx, rows.map(({ id }) => id));
  return rows.flatMap(({ id, code, customer }) => {
    const all = history.get(id) ?? [];
    // The trip of the newest one that did not fit is the one to decide about.
    const open = all.findLast(({ verdict }) => verdict === 'conflict' || verdict === 'late');
    return open ? [{ invoiceId: id, code, customer, settled, trip: open.trip, events: all.filter(({ trip }) => trip.id === open.trip.id) }] : [];
  });
}

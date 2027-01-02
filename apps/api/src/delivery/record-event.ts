import { applyEvent, type DeliveryEvent, type Outcome, type RecordedVerdict } from '@drms/shared';
import { and, eq, isNull } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { deliveryEvents, invoices, tripInvoices } from '../db/schema/index.ts';
import { ApiError } from '../http/api-error.ts';
import { takeOwnTrip } from '../trips/trip-access.ts';
import { setStatus } from '../trips/trip-invoices.ts';
import { bringBack, leaveForLater } from './postpone-stops.ts';
import { readResults } from './results.ts';

export const statusAfter = (outcome: Outcome) => (outcome === 'delivered' ? 'delivered' : 'in_trip');

/**
 * Takes in what the phone recorded, perhaps hours later and perhaps twice. Whatever does not fit is
 * kept as well and waits for an admin: nothing that was reported from the road is ever lost.
 */
export async function recordEvent(tx: Tx, actor: Actor, tripId: string, event: DeliveryEvent): Promise<RecordedVerdict> {
  // Everybody takes turns here, so two phones never judge the same invoice at once.
  const trip = await takeOwnTrip(tx, actor, tripId);
  const [known] = await tx.select().from(deliveryEvents).where(eq(deliveryEvents.id, event.id));
  if (known) {
    if (known.actorId !== actor.id || known.tripId !== tripId) throw new ApiError('DUPLICATE', 'Kết quả này trùng mã với kết quả khác.');
    return known.verdict;
  }
  const [invoice] = await tx
    .select({ id: invoices.id })
    .from(invoices)
    .where(and(eq(invoices.orgId, actor.orgId), eq(invoices.id, event.invoiceId)))
    .for('no key update');
  if (!invoice) throw new ApiError('NOT_FOUND', 'Không còn hóa đơn này.');

  const held = await tx.$count(tripInvoices, and(eq(tripInvoices.tripId, tripId), eq(tripInvoices.invoiceId, invoice.id), isNull(tripInvoices.removedAt)));
  const current = (await readResults(tx, tripId))[invoice.id];
  const judged = applyEvent(current, event).verdict;
  let fits = trip.status === 'running' && held > 0;
  // It left this trip when it was postponed, and comes back unless somebody has other plans by now.
  if (trip.status === 'running' && !held && judged === 'applied' && current?.outcome === 'postponed') fits = await bringBack(tx, actor, tripId, invoice.id);
  const verdict = judged === 'same' || fits ? judged : 'late';

  const { id, outcome, reason, date, moveTo, replaces, at, gps, gpsProblem } = event;
  await tx.insert(deliveryEvents).values({
    id,
    orgId: actor.orgId,
    tripId,
    invoiceId: invoice.id,
    actorId: actor.id,
    outcome,
    reason,
    date,
    moveTo,
    replaces,
    verdict,
    lat: gps?.lat,
    lng: gps?.lng,
    accuracyM: gps?.accuracyM,
    gpsProblem,
    deviceAt: new Date(at),
  });
  if (verdict === 'applied') {
    if (outcome === 'postponed') await leaveForLater(tx, actor, tripId, invoice.id, { date: date!, moveTo });
    else await setStatus(tx, [invoice.id], statusAfter(outcome));
  }
  if (verdict === 'conflict' || verdict === 'late') await tx.update(invoices).set({ needsReview: true }).where(eq(invoices.id, invoice.id));
  return verdict;
}

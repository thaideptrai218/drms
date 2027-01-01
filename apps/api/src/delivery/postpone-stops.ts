import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { invoices, tripInvoices, trips } from '../db/schema/index.ts';
import { mayPrepare } from '../trips/trip-access.ts';
import { findHolders, setStatus, takeOut, touchTrips } from '../trips/trip-invoices.ts';

/**
 * Takes an invoice out of the trip on the road, in one go with putting it into the trip the driver
 * chose. The phone may have chosen hours ago: a trip that left or was cancelled since no longer
 * takes anything, and then the invoice waits for its day.
 */
export async function leaveForLater(tx: Tx, actor: Actor, tripId: string, invoiceId: string, { date, moveTo }: { date: string; moveTo?: string | undefined }) {
  const [chosen] = moveTo ? await tx.select().from(trips).where(and(eq(trips.orgId, actor.orgId), eq(trips.id, moveTo))) : [];
  const target = chosen && mayPrepare(actor, chosen) ? chosen : undefined;
  await tx
    .update(tripInvoices)
    .set({ removedAt: new Date(), removedBy: actor.id, movedTo: target?.id ?? null, returned: true })
    .where(and(eq(tripInvoices.tripId, tripId), eq(tripInvoices.invoiceId, invoiceId), isNull(tripInvoices.removedAt)));
  if (target) {
    await tx.insert(tripInvoices).values({ orgId: actor.orgId, tripId: target.id, invoiceId, addedBy: actor.id });
    await touchTrips(tx, [target.id]);
  }
  await setStatus(tx, [invoiceId], target ? 'in_trip' : 'waiting');
  await tx.update(invoices).set({ deliverOn: target ? null : date }).where(eq(invoices.id, invoiceId));
}

/** Undoes that. False when the invoice has gone somewhere else meanwhile, which only people can sort out. */
export async function bringBack(tx: Tx, actor: Actor, tripId: string, invoiceId: string) {
  const [stay] = await tx
    .select()
    .from(tripInvoices)
    .where(and(eq(tripInvoices.tripId, tripId), eq(tripInvoices.invoiceId, invoiceId), tripInvoices.returned))
    .orderBy(desc(tripInvoices.addedAt))
    .limit(1);
  if (!stay) return false;
  const holder = (await findHolders(tx, [invoiceId])).get(invoiceId);
  if (holder) {
    if (holder.trip.id !== stay.movedTo || !mayPrepare(actor, holder.trip)) return false;
    await takeOut(tx, actor, holder.trip, [invoiceId]);
    await touchTrips(tx, [holder.trip.id]);
  } else {
    const [invoice] = await tx.select({ status: invoices.status }).from(invoices).where(eq(invoices.id, invoiceId));
    if (invoice?.status !== 'waiting') return false;
  }
  await tx.update(tripInvoices).set({ removedAt: null, removedBy: null, movedTo: null, returned: false }).where(eq(tripInvoices.id, stay.id));
  await tx.update(invoices).set({ deliverOn: null }).where(eq(invoices.id, invoiceId));
  return true;
}

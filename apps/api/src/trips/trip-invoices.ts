import { type AddInvoicesResult, INVOICE_STATUS, type InvoiceStatus, type TripStatus } from '@drms/shared';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { invoices, tripInvoices, trips, users } from '../db/schema/index.ts';
import { explainDuplicates } from '../db/unique-violation.ts';
import { writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import { isNotStarted, mayPrepare, takeTripToFill, takeTripToPrepare } from './trip-access.ts';
import { extendRunningRoute } from './trip-route.ts';

const isActive = isNull(tripInvoices.removedAt);

/** Where each invoice is now. Locks the invoices, whose status others may change without taking turns. */
async function lockInvoices(tx: Tx, actor: Actor, ids: readonly string[]) {
  const rows = await tx
    .select({ id: invoices.id, code: invoices.code, status: invoices.status })
    .from(invoices)
    .where(and(eq(invoices.orgId, actor.orgId), inArray(invoices.id, [...ids])))
    .orderBy(invoices.id)
    .for('no key update');
  const places = await tx
    .select({ invoiceId: tripInvoices.invoiceId, trip: trips, holder: users.name })
    .from(tripInvoices)
    .innerJoin(trips, eq(trips.id, tripInvoices.tripId))
    .innerJoin(users, eq(users.id, trips.assigneeId))
    .where(and(inArray(tripInvoices.invoiceId, rows.map(({ id }) => id)), isActive));
  const byInvoice = new Map(places.map((place) => [place.invoiceId, place]));
  return new Map(rows.map((row) => [row.id, { ...row, place: byInvoice.get(row.id) }]));
}

export const setStatus = (tx: Tx, ids: string[], status: InvoiceStatus) =>
  tx.update(invoices).set({ status, version: sql`${invoices.version} + 1` }).where(inArray(invoices.id, ids));

/** A route that was worked out no longer fits once the stops change. */
export const touchTrips = (tx: Tx, ids: string[]) =>
  tx.update(trips).set({ status: 'draft', version: sql`${trips.version} + 1` }).where(inArray(trips.id, ids));

/**
 * Puts invoices into a trip, taking them out of other trips when the person saw them there. What
 * somebody else took in the meantime is refused by name while the rest still goes in.
 */
export async function addInvoices(
  tx: Tx,
  actor: Actor,
  tripId: string,
  items: readonly { id: string; from: string | null }[],
): Promise<AddInvoicesResult> {
  const trip = await takeTripToFill(tx, actor, tripId);
  const wanted = new Map(items.map((item) => [item.id, item.from]));
  const found = await lockInvoices(tx, actor, [...wanted.keys()]);
  const result: AddInvoicesResult = { added: [], refused: [] };
  const postponed = new Set(
    (await tx.select({ id: tripInvoices.invoiceId }).from(tripInvoices).where(and(eq(tripInvoices.tripId, tripId), tripInvoices.returned))).map(({ id }) => id),
  );
  const sources = new Map<string, { trip: { id: string; assigneeId: string; status: TripStatus }; ids: string[] }>();
  for (const [id, from] of wanted) {
    const invoice = found.get(id);
    const refuse = (message: string) => result.refused.push({ id, code: invoice?.code ?? '', message });
    if (!invoice) refuse('Không còn hóa đơn này.');
    else if (invoice.place?.trip.id === tripId) result.added.push(id);
    else if (postponed.has(id)) refuse('Tờ này đã để hôm khác trong chính chuyến này. Mở Cả tuyến, bấm Sửa ở điểm đó để giao lại.');
    else if (invoice.place) {
      const { trip: source, holder } = invoice.place;
      if (source.id !== from) refuse(`${holder === actor.name ? 'Bạn' : holder} vừa lấy vào chuyến ${source.name}.`);
      else if (!mayPrepare(actor, source)) {
        refuse(source.status === 'running' ? `${holder} đang đi giao tờ này.` : `Đang ở chuyến của ${holder}. Nhờ ${holder} hoặc kho chuyển sang.`);
      } else {
        const group = sources.get(source.id) ?? { trip: source, ids: [] };
        group.ids.push(id);
        sources.set(source.id, group);
        result.added.push(id);
      }
    } else if (invoice.status !== 'waiting') refuse(`Tờ này ${INVOICE_STATUS[invoice.status].toLowerCase()}.`);
    else result.added.push(id);
  }

  const incoming = result.added.filter((id) => found.get(id)!.place?.trip.id !== tripId);
  if (!incoming.length) return result;
  for (const source of sources.values()) await takeOut(tx, actor, source.trip, source.ids, tripId);
  await explainDuplicates({ trip_invoices_one_active: 'Có tờ vừa được người khác lấy. Tải lại rồi chọn lại.' }, () =>
    tx.insert(tripInvoices).values(incoming.map((invoiceId) => ({ orgId: actor.orgId, tripId, invoiceId, addedBy: actor.id }))),
  );
  // Back where it was taken from, so there is nothing left to tell the holder.
  await tx
    .update(tripInvoices)
    .set({ unseen: false })
    .where(and(eq(tripInvoices.tripId, tripId), inArray(tripInvoices.invoiceId, incoming), tripInvoices.unseen));
  await setStatus(tx, incoming, 'in_trip');
  await touchTrips(tx, [...(isNotStarted(trip.status) ? [trip.id] : []), ...sources.keys()]);
  if (!isNotStarted(trip.status)) await extendRunningRoute(tx, actor, trip);
  await writeAudit(tx, actor, { action: 'add-invoices', entityType: 'trip', entityId: tripId, detail: { ids: incoming, from: [...sources.keys()] } });
  return result;
}

/** Ends the stay of these invoices in a trip and lets its holder know when it was not their doing. */
export const takeOut = (tx: Tx, actor: Actor, trip: { id: string; assigneeId: string }, ids: string[], movedTo: string | null = null) =>
  tx
    .update(tripInvoices)
    .set({ removedAt: new Date(), removedBy: actor.id, movedTo, unseen: trip.assigneeId !== actor.id })
    .where(and(eq(tripInvoices.tripId, trip.id), inArray(tripInvoices.invoiceId, ids), isActive))
    .returning({ id: tripInvoices.invoiceId });

export async function removeInvoices(tx: Tx, actor: Actor, tripId: string, ids: string[]) {
  const trip = await takeTripToPrepare(tx, actor, tripId);
  const removed = (await takeOut(tx, actor, trip, ids)).map(({ id }) => id);
  // Already out: the same tap arrived twice.
  if (!removed.length) return;
  await setStatus(tx, removed, 'waiting');
  await touchTrips(tx, [tripId]);
  await writeAudit(tx, actor, { action: 'remove-invoices', entityType: 'trip', entityId: tripId, detail: { ids: removed } });
}

/** Lets go of everything in a trip. */
export async function releaseInvoices(tx: Tx, actor: Actor, trip: { id: string; assigneeId: string }) {
  const rows = await tx.select({ id: tripInvoices.invoiceId }).from(tripInvoices).where(and(eq(tripInvoices.tripId, trip.id), isActive));
  if (!rows.length) return;
  const ids = rows.map(({ id }) => id);
  await takeOut(tx, actor, trip, ids);
  await setStatus(tx, ids, 'waiting');
}

/** The trips that have these invoices, by invoice. */
export async function findHolders(tx: Tx, invoiceIds: string[]) {
  const rows = invoiceIds.length
    ? await tx
        .select({ invoiceId: tripInvoices.invoiceId, trip: trips, holder: users.name })
        .from(tripInvoices)
        .innerJoin(trips, eq(trips.id, tripInvoices.tripId))
        .innerJoin(users, eq(users.id, trips.assigneeId))
        .where(and(inArray(tripInvoices.invoiceId, invoiceIds), isActive))
    : [];
  return new Map(rows.map((row) => [row.invoiceId, row]));
}

/** An import takes an invoice out of a trip that has not left, putting its correction in the same place if there is one. */
export async function dropFromTrip(tx: Tx, actor: Actor, invoiceId: string, correctionId?: string) {
  const held = (await findHolders(tx, [invoiceId])).get(invoiceId);
  if (!held || !mayPrepare(actor, held.trip)) {
    throw new ApiError('INVALID_TRANSITION', 'Có chuyến vừa xuất phát. Chọn lại file để xem trước lần nữa.');
  }
  await takeOut(tx, actor, held.trip, [invoiceId]);
  await setStatus(tx, [invoiceId], 'waiting');
  if (correctionId) {
    await tx.insert(tripInvoices).values({ orgId: actor.orgId, tripId: held.trip.id, invoiceId: correctionId, addedBy: actor.id });
    await setStatus(tx, [correctionId], 'in_trip');
  }
  await touchTrips(tx, [held.trip.id]);
}

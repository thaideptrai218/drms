import type { NewTripInput, TripDetail, TripInput, TripSummary } from '@drms/shared';
import { and, asc, count, countDistinct, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { photoStamp } from '../customers/customers.ts';
import { nextVersion } from '../db/save-guard.ts';
import {
  customerLocations,
  customerPhotos,
  customers,
  deliveryPoints,
  invoices,
  regions,
  tripInvoices,
  trips,
  users,
  vehicles,
} from '../db/schema/index.ts';
import { changedFields, writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import { findTrip, mayPrepare, takeTripToPrepare } from './trip-access.ts';
import { releaseInvoices } from './trip-invoices.ts';

const CLOSED_SHOWN = 20;

const selectSummaries = (tx: Tx, where: SQL | undefined) =>
  tx
    .select({
      id: trips.id,
      name: trips.name,
      date: trips.date,
      status: trips.status,
      assignee: { id: users.id, name: users.name },
      invoices: count(tripInvoices.id),
      stops: countDistinct(invoices.pointId),
    })
    .from(trips)
    .innerJoin(users, eq(users.id, trips.assigneeId))
    .leftJoin(tripInvoices, and(eq(tripInvoices.tripId, trips.id), isNull(tripInvoices.removedAt)))
    .leftJoin(invoices, eq(invoices.id, tripInvoices.invoiceId))
    .where(where)
    .groupBy(trips.id, users.id)
    .$dynamic();

/** Drivers see their own trips; the others see everyone's, or one person's. */
export async function listTrips(tx: Tx, actor: Actor, assigneeId: string | undefined): Promise<{ open: TripSummary[]; closed: TripSummary[] }> {
  const holder = actor.role === 'driver' ? actor.id : assigneeId;
  const mine = and(eq(trips.orgId, actor.orgId), holder ? eq(trips.assigneeId, holder) : undefined);
  const open = await selectSummaries(tx, and(mine, inArray(trips.status, ['draft', 'ready', 'running']))).orderBy(asc(trips.date), asc(trips.createdAt));
  const closed = await selectSummaries(tx, and(mine, inArray(trips.status, ['done', 'cancelled'])))
    .orderBy(desc(trips.date), desc(trips.createdAt))
    .limit(CLOSED_SHOWN);
  return { open, closed };
}

export async function readTrip(tx: Tx, actor: Actor, id: string): Promise<TripDetail> {
  const { trip, holder } = await findTrip(tx, actor, id);
  const rows = await tx
    .select({
      invoice: invoices,
      customer: customers,
      point: deliveryPoints,
      regionName: regions.name,
      location: customerLocations,
      photoAt: customerPhotos.updatedAt,
    })
    .from(tripInvoices)
    .innerJoin(invoices, eq(invoices.id, tripInvoices.invoiceId))
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .innerJoin(deliveryPoints, eq(deliveryPoints.id, invoices.pointId))
    .leftJoin(customerLocations, and(eq(customerLocations.pointId, deliveryPoints.id), isNull(customerLocations.replacedAt)))
    .leftJoin(customerPhotos, eq(customerPhotos.customerId, customers.id))
    .leftJoin(regions, eq(regions.id, customers.regionId))
    .where(and(eq(tripInvoices.tripId, id), isNull(tripInvoices.removedAt)))
    .orderBy(asc(tripInvoices.addedAt), asc(invoices.code));
  const other = alias(trips, 'other');
  const takenOut = await tx
    .select({ code: invoices.code, by: users.name, to: other.name })
    .from(tripInvoices)
    .innerJoin(invoices, eq(invoices.id, tripInvoices.invoiceId))
    .innerJoin(users, eq(users.id, tripInvoices.removedBy))
    .leftJoin(other, eq(other.id, tripInvoices.movedTo))
    .where(and(eq(tripInvoices.tripId, id), tripInvoices.unseen))
    .orderBy(asc(invoices.code));
  const items = rows.map(({ invoice, customer, point, regionName, location, photoAt }) => {
    const own = point.key === '';
    return {
      id: invoice.id,
      code: invoice.code,
      date: invoice.date,
      note: invoice.note,
      customerId: customer.id,
      pointId: point.id,
      name: own ? customer.name : point.name || customer.name,
      phone: own ? customer.phone : point.phone,
      address: own ? customer.address : point.address,
      region: regionName ?? customer.regionText,
      photo: photoStamp(photoAt),
      location: location && { lat: location.lat, lng: location.lng },
    };
  });
  return {
    id,
    name: trip.name,
    date: trip.date,
    status: trip.status,
    assignee: { id: trip.assigneeId, name: holder },
    invoices: items.length,
    stops: new Set(items.map(({ pointId }) => pointId)).size,
    items,
    regionIds: trip.regionIds,
    vehicleId: trip.vehicleId,
    canEdit: mayPrepare(actor, trip),
    takenOut,
    version: trip.version,
  };
}

/** Checks the people and things a trip refers to. `current` may keep what has been retired since. */
async function checkInput(tx: Tx, actor: Actor, input: TripInput, current?: typeof trips.$inferSelect) {
  const assigneeId = input.assigneeId ?? current?.assigneeId ?? actor.id;
  if (actor.role === 'driver' && assigneeId !== actor.id) {
    throw new ApiError('FORBIDDEN', 'Tài xế chỉ tạo chuyến cho mình. Nhờ kho giao chuyến cho người khác.');
  }
  if (assigneeId !== current?.assigneeId) {
    const active = and(eq(users.orgId, actor.orgId), eq(users.id, assigneeId), isNull(users.disabledAt));
    if (!(await tx.$count(users, active))) throw new ApiError('VALIDATION_FAILED', 'Người này không còn hoạt động. Chọn người giao khác.');
  }
  if (input.vehicleId && input.vehicleId !== current?.vehicleId) {
    const active = and(eq(vehicles.orgId, actor.orgId), eq(vehicles.id, input.vehicleId), vehicles.active);
    if (!(await tx.$count(vehicles, active))) throw new ApiError('VALIDATION_FAILED', 'Xe này không còn dùng. Chọn xe khác.');
  }
  const regionIds = [...new Set(input.regionIds)];
  if (regionIds.length) {
    const known = await tx.$count(regions, and(eq(regions.orgId, actor.orgId), inArray(regions.id, regionIds)));
    if (known !== regionIds.length) throw new ApiError('VALIDATION_FAILED', 'Có khu vực không còn. Chọn lại khu vực.');
  }
  return { name: input.name, date: input.date, vehicleId: input.vehicleId, regionIds, assigneeId };
}

export async function createTrip(tx: Tx, actor: Actor, { id, ...input }: NewTripInput) {
  const fields = await checkInput(tx, actor, input);
  const [row] = await tx
    .insert(trips)
    .values({ ...fields, id, orgId: actor.orgId, createdBy: actor.id })
    .onConflictDoNothing()
    .returning({ id: trips.id });
  if (row) {
    await writeAudit(tx, actor, { action: 'create', entityType: 'trip', entityId: id });
    return id;
  }
  // The first answer got lost and the form was sent again, perhaps with other values.
  const before = await takeTripToPrepare(tx, actor, id);
  if (before.createdBy !== actor.id || before.version !== 1) {
    throw new ApiError('DUPLICATE', 'Chuyến này đã được tạo rồi. Mở danh sách chuyến để sửa tiếp.');
  }
  await tx.update(trips).set(fields).where(eq(trips.id, id));
  return id;
}

export async function updateTrip(tx: Tx, actor: Actor, target: { id: string; version: number }, input: TripInput) {
  const before = await takeTripToPrepare(tx, actor, target.id);
  const version = nextVersion(before, target.version);
  const fields = await checkInput(tx, actor, input, before);
  await tx.update(trips).set({ ...fields, version }).where(eq(trips.id, target.id));
  await writeAudit(tx, actor, { action: 'update', entityType: 'trip', entityId: target.id, detail: { fields: changedFields(before, fields) } });
}

/** Every invoice goes back to waiting, for others to take. */
export async function cancelTrip(tx: Tx, actor: Actor, target: { id: string; version: number }) {
  const trip = await takeTripToPrepare(tx, actor, target.id);
  const version = nextVersion(trip, target.version);
  await releaseInvoices(tx, actor, trip);
  await tx.update(trips).set({ status: 'cancelled', version }).where(eq(trips.id, trip.id));
  await writeAudit(tx, actor, { action: 'cancel', entityType: 'trip', entityId: trip.id });
}

/** The holder has read which invoices others took out. */
export async function markSeen(tx: Tx, actor: Actor, id: string) {
  const { trip } = await findTrip(tx, actor, id);
  if (trip.assigneeId !== actor.id) return;
  await tx.update(tripInvoices).set({ unseen: false }).where(and(eq(tripInvoices.tripId, id), tripInvoices.unseen));
}

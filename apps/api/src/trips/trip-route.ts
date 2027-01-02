import { type ComputedRoute, type ComputeRouteInput, type Coordinates, MAX_STOPS, type TripInvoice, type TripRoute } from '@drms/shared';
import { and, desc, eq, exists, inArray, isNull, sql } from 'drizzle-orm';
import { type Actor, type Tx, withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { nextVersion } from '../db/save-guard.ts';
import { invoices, type StopSnapshot, tripInvoices, trips, tripVersions } from '../db/schema/index.ts';
import { writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import { planRoute, UnreachableStopError } from '../routing/plan-route.ts';
import type { RoutingProvider } from '../routing/routing-provider.ts';
import { takeTripToPrepare } from './trip-access.ts';
import { readDepot, readItems } from './trip-items.ts';

type Trip = typeof trips.$inferSelect;

export const latestVersion = async (tx: Tx, tripId: string) =>
  (await tx.select().from(tripVersions).where(eq(tripVersions.tripId, tripId)).orderBy(desc(tripVersions.no)).limit(1))[0];

/** The last order decided for a trip, fitted to the stops it has now. */
export async function readRoute(tx: Tx, trip: Trip, items: readonly TripInvoice[]): Promise<TripRoute | null> {
  const version = await latestVersion(tx, trip.id);
  if (!version) return null;
  const now = new Set(items.map(({ pointId }) => pointId));
  const kept = version.snapshot.stops.map(({ pointId }) => pointId).filter((id) => now.delete(id));
  return { order: [...kept, ...now], source: version.source, stale: trip.status === 'draft' };
}

/** One stop for each place, with its invoices. */
function groupStops(items: readonly TripInvoice[]) {
  const stops = new Map<string, Omit<StopSnapshot, 'location'> & { location: Coordinates | null }>();
  for (const { id, code, note, pointId, customerId, name, phone, address, region, photo, location, customerNote } of items) {
    const stop = stops.get(pointId) ?? { pointId, customerId, name, phone, address, region, photo, location, note: customerNote, invoices: [] };
    stop.invoices.push({ id, code, note });
    stops.set(pointId, stop);
  }
  return stops;
}

const tooMany = (stops: number) => new ApiError('VALIDATION_FAILED', `Chuyến có ${stops} điểm, tối đa ${MAX_STOPS}. Chuyển bớt sang chuyến khác theo khu vực.`);

/** The trip's stops in the order that was sent, when everything a route needs is there. */
async function readStops(tx: Tx, actor: Actor, trip: Trip, order: readonly string[]) {
  const depot = await readDepot(tx, actor.orgId);
  if (!depot?.location) throw new ApiError('VALIDATION_FAILED', 'Chưa có vị trí kho nên chưa xếp được đường. Nhờ quản trị thêm trong Cài đặt, Kho.');
  const stops = groupStops(await readItems(tx, trip.id));
  if (stops.size > MAX_STOPS) {
    throw tooMany(stops.size);
  }
  if (order.length !== stops.size || new Set(order).size !== stops.size || !order.every((id) => stops.has(id))) {
    throw new ApiError('VERSION_CONFLICT', 'Chuyến vừa có thay đổi về hóa đơn. Mở lại chuyến rồi xếp đường.');
  }
  const ordered = order.map((id) => {
    const { location, ...stop } = stops.get(id)!;
    if (!location) throw new ApiError('VALIDATION_FAILED', `${stop.name} chưa có tọa độ. Thêm tọa độ, hoặc bỏ khỏi chuyến.`);
    return { ...stop, location };
  });
  return { depot: { name: depot.name, location: depot.location }, stops: ordered };
}

/** Asks the road service. Nothing is saved: the person looks at it first. */
export async function computeRoute(db: Db, actor: Actor, routing: RoutingProvider | undefined, tripId: string, input: ComputeRouteInput): Promise<ComputedRoute> {
  const { depot, stops } = await withActor(db, actor, async (tx) => readStops(tx, actor, await takeTripToPrepare(tx, actor, tripId), input.order));
  if (!routing) throw new ApiError('PROVIDER_UNAVAILABLE', 'Máy chủ chưa có key tính đường nên chưa xếp đường tự động được. Tự xếp thứ tự rồi vẫn đi được.');
  try {
    const places = stops.map(({ pointId, name, region, location }) => ({ id: pointId, name, region, location }));
    return await planRoute(routing, depot.location, places, input);
  } catch (error) {
    if (!(error instanceof UnreachableStopError)) throw error;
    const who = error.stop?.name ?? 'một điểm trong chuyến';
    throw new ApiError('ROUTE_UNREACHABLE', `Không tìm được đường tới ${who}. Sửa lại vị trí, hoặc bỏ khỏi chuyến.`);
  }
}

/** Writes down a decision about the order, with everything about the stops as it is known now. */
export async function addVersion(tx: Tx, actor: Actor, trip: Trip, source: TripRoute['source'], order: readonly string[]) {
  const snapshot = await readStops(tx, actor, trip, order);
  const no = ((await latestVersion(tx, trip.id))?.no ?? 0) + 1;
  await tx.insert(tripVersions).values({ orgId: actor.orgId, tripId: trip.id, no, source, snapshot, createdBy: actor.id });
  return snapshot;
}

/**
 * Puts what was added on the road at the end. What the driver already has on the phone stays as it
 * was when the trip started, even if a customer was changed since.
 */
export async function extendRunningRoute(tx: Tx, actor: Actor, trip: Trip) {
  const before = (await latestVersion(tx, trip.id))!;
  const known = new Map(before.snapshot.stops.map((stop) => [stop.pointId, stop]));
  const stops = [...before.snapshot.stops];
  for (const stop of groupStops(await readItems(tx, trip.id)).values()) {
    const old = known.get(stop.pointId);
    if (old) stops[stops.indexOf(old)] = { ...old, invoices: stop.invoices };
    else if (stop.location) stops.push({ ...stop, location: stop.location });
    else throw new ApiError('VALIDATION_FAILED', `${stop.name} chưa có tọa độ. Thêm tọa độ rồi mới thêm vào chuyến đang đi.`);
  }
  if (stops.length > MAX_STOPS) throw tooMany(stops.length);
  await tx.insert(tripVersions).values({ orgId: actor.orgId, tripId: trip.id, no: before.no + 1, source: before.source, snapshot: { ...before.snapshot, stops }, createdBy: actor.id });
}

export async function saveRoute(tx: Tx, actor: Actor, target: { id: string; version: number }, source: TripRoute['source'], order: readonly string[]) {
  const trip = await takeTripToPrepare(tx, actor, target.id);
  const version = nextVersion(trip, target.version);
  await addVersion(tx, actor, trip, source, order);
  await tx.update(trips).set({ status: 'ready', version }).where(eq(trips.id, trip.id));
  await writeAudit(tx, actor, { action: 'save-route', entityType: 'trip', entityId: trip.id, detail: { source, stops: order.length } });
}

/** A route worked out for another place has to be looked at again. Without `pointIds`: the warehouse moved. */
export async function outdateRoutes(tx: Tx, orgId: string, pointIds?: readonly string[]) {
  const visits = pointIds && exists(
    tx
      .select({ id: tripInvoices.id })
      .from(tripInvoices)
      .innerJoin(invoices, eq(invoices.id, tripInvoices.invoiceId))
      .where(and(eq(tripInvoices.tripId, trips.id), isNull(tripInvoices.removedAt), inArray(invoices.pointId, [...pointIds]))),
  );
  await tx
    .update(trips)
    .set({ status: 'draft', version: sql`${trips.version} + 1` })
    .where(and(eq(trips.orgId, orgId), eq(trips.status, 'ready'), visits));
}

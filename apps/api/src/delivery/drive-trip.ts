import { type DriverTrip, isSettled } from '@drms/shared';
import { and, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import type { completeInputSchema, reorderInputSchema } from '@drms/shared';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { nextVersion } from '../db/save-guard.ts';
import { invoices, tripInvoices, trips, tripVersions } from '../db/schema/index.ts';
import { explainDuplicates } from '../db/unique-violation.ts';
import { writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import { findTrip, takeOwnTrip } from '../trips/trip-access.ts';
import { readItems } from '../trips/trip-items.ts';
import { latestVersion } from '../trips/trip-route.ts';
import { readResults } from './results.ts';

/** What the phone takes along. Comes from the saved route, so it does not change under way. */
export async function readDriverTrip(tx: Tx, actor: Actor, id: string): Promise<DriverTrip> {
  const { trip, holder } = await findTrip(tx, actor, id);
  if (trip.assigneeId !== actor.id) throw new ApiError('FORBIDDEN', `Chuyến này của ${holder}. Chỉ ${holder} đi giao được.`);
  const route = await latestVersion(tx, id);
  if (!route || trip.status === 'draft') throw new ApiError('INVALID_TRANSITION', 'Chuyến này chưa xếp đường. Xếp đường rồi mới đi được.');
  const { depot, stops, placed = [] } = route.snapshot;
  return {
    id,
    name: trip.name,
    date: trip.date,
    status: trip.status,
    version: trip.version,
    routeNo: route.no,
    depot,
    stops: stops.map((stop) => ({ ...stop, note: stop.note ?? '' })),
    placed,
    results: await readResults(tx, id),
  };
}

const BUSY = {
  trips_one_running_per_person: 'Bạn còn một chuyến đang đi. Kết thúc chuyến đó rồi mới đi chuyến này.',
  trips_one_running_per_vehicle: 'Xe này đang đi chuyến khác. Chọn xe khác, hoặc chờ chuyến kia kết thúc.',
};

export async function startTrip(tx: Tx, actor: Actor, target: { id: string; version: number }) {
  const trip = await takeOwnTrip(tx, actor, target.id);
  // The answer got lost and the phone asks again.
  if (trip.status === 'running') return;
  if (trip.status === 'draft') throw new ApiError('INVALID_TRANSITION', 'Chuyến vừa có thay đổi nên đường đi đã cũ. Xếp lại đường rồi đi.');
  if (trip.status !== 'ready') throw new ApiError('INVALID_TRANSITION', 'Chuyến này đã xong hoặc đã hủy.');
  const version = nextVersion(trip, target.version);
  await explainDuplicates(BUSY, () => tx.update(trips).set({ status: 'running', startedAt: new Date(), version }).where(eq(trips.id, trip.id)));
  await writeAudit(tx, actor, { action: 'start', entityType: 'trip', entityId: trip.id });
}

/** A new order decided on the road. The stops themselves stay as they were when the trip left. */
export async function reorderTrip(tx: Tx, actor: Actor, id: string, { routeNo, order, placed, source }: z.infer<typeof reorderInputSchema>) {
  const trip = await takeOwnTrip(tx, actor, id);
  if (trip.status !== 'running') throw new ApiError('INVALID_TRANSITION', 'Chuyến này không còn đang đi.');
  const before = (await latestVersion(tx, id))!;
  const stops = new Map(before.snapshot.stops.map((stop) => [stop.pointId, stop]));
  if (before.no !== routeNo || order.length !== stops.size || new Set(order).size !== stops.size || !order.every((each) => stops.has(each))) {
    throw new ApiError('VERSION_CONFLICT', 'Thứ tự của chuyến vừa được đổi trên máy khác.');
  }
  const snapshot = { ...before.snapshot, stops: order.map((each) => stops.get(each)!), placed };
  await tx.insert(tripVersions).values({ orgId: actor.orgId, tripId: id, no: before.no + 1, source, snapshot, createdBy: actor.id });
  return before.no + 1;
}

/** Back at the warehouse. Whatever was not delivered waits again, on its new day if there is one. */
export async function completeTrip(tx: Tx, actor: Actor, id: string, { open }: z.infer<typeof completeInputSchema>) {
  const trip = await takeOwnTrip(tx, actor, id);
  if (trip.status === 'done') return;
  if (trip.status !== 'running') throw new ApiError('INVALID_TRANSITION', 'Chuyến này chưa bắt đầu hoặc đã hủy.');
  const items = await readItems(tx, id);
  const undone = items.filter(({ result }) => !isSettled(result ?? undefined));
  const seen = new Set(open);
  if (undone.length !== seen.size || !undone.every((item) => seen.has(item.id))) {
    throw new ApiError('VERSION_CONFLICT', 'Chuyến vừa có kết quả hoặc hóa đơn mới. Xem lại rồi kết thúc.');
  }
  const back = items.filter(({ result }) => result?.outcome !== 'delivered');
  if (back.length) {
    const ids = back.map((item) => item.id);
    await tx
      .update(tripInvoices)
      .set({ removedAt: new Date(), removedBy: actor.id, returned: true })
      .where(and(eq(tripInvoices.tripId, id), inArray(tripInvoices.invoiceId, ids)));
    for (const { id: invoiceId, result } of back) {
      await tx.update(invoices).set({ status: 'waiting', deliverOn: result?.date ?? null }).where(eq(invoices.id, invoiceId));
    }
  }
  await tx.update(trips).set({ status: 'done', finishedAt: new Date(), version: trip.version + 1 }).where(eq(trips.id, id));
  await writeAudit(tx, actor, { action: 'complete', entityType: 'trip', entityId: id, detail: { total: items.length, back: back.length, open: undone.length } });
}

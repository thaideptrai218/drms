import type { TripStatus } from '@drms/shared';
import { and, eq } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { takeTurns } from '../db/save-guard.ts';
import { trips, users } from '../db/schema/index.ts';
import { ApiError } from '../http/api-error.ts';

const NOT_STARTED: readonly TripStatus[] = ['draft', 'ready'];
export const isNotStarted = (status: TripStatus) => NOT_STARTED.includes(status);

/** Warehouse and admin prepare every trip; a driver only their own. */
export const mayPrepare = (actor: Actor, trip: { assigneeId: string; status: TripStatus }) =>
  isNotStarted(trip.status) && (actor.role !== 'driver' || trip.assigneeId === actor.id);

/** On the road only the person who drives adds to the trip. */
export const mayFill = (actor: Actor, trip: { assigneeId: string; status: TripStatus }) =>
  mayPrepare(actor, trip) || (trip.status === 'running' && trip.assigneeId === actor.id);

export async function findTrip(tx: Tx, actor: Actor, id: string) {
  const [row] = await tx
    .select({ trip: trips, holder: users.name })
    .from(trips)
    .innerJoin(users, eq(users.id, trips.assigneeId))
    .where(and(eq(trips.orgId, actor.orgId), eq(trips.id, id)));
  if (!row) throw new ApiError('NOT_FOUND', 'Không tìm thấy chuyến này.');
  if (actor.role === 'driver' && row.trip.assigneeId !== actor.id) {
    throw new ApiError('FORBIDDEN', `Chuyến này của ${row.holder}. Chỉ ${row.holder}, kho hoặc quản trị mở được.`);
  }
  return row;
}

/**
 * Everything that decides which trip has an invoice takes turns within the organization, so two
 * trips never have to be locked in the right order.
 */
export async function takeTripToPrepare(tx: Tx, actor: Actor, id: string) {
  const { trip } = await takeTrip(tx, actor, id);
  if (!isNotStarted(trip.status)) throw closed(trip.status);
  return trip;
}

/** To put invoices in, which the driver may also do on the road. */
export async function takeTripToFill(tx: Tx, actor: Actor, id: string) {
  const { trip } = await takeTrip(tx, actor, id);
  if (!isNotStarted(trip.status) && !mayFill(actor, trip)) throw closed(trip.status);
  return trip;
}

/** For whoever drives it, whatever its status. */
export async function takeOwnTrip(tx: Tx, actor: Actor, id: string) {
  const { trip, holder } = await takeTrip(tx, actor, id);
  if (trip.assigneeId !== actor.id) throw new ApiError('FORBIDDEN', `Chuyến này của ${holder}. Chỉ ${holder} ghi kết quả được.`);
  return trip;
}

async function takeTrip(tx: Tx, actor: Actor, id: string) {
  await takeTurns(tx, actor.orgId);
  return findTrip(tx, actor, id);
}

function closed(status: TripStatus) {
  const why = { running: 'đang đi', done: 'đã xong', cancelled: 'đã hủy' }[status as 'running' | 'done' | 'cancelled'];
  return new ApiError('INVALID_TRANSITION', `Chuyến này ${why} nên không sửa được nữa.`);
}

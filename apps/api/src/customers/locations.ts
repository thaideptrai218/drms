import { type Coordinates, distanceM, type LocationInput, type LocationSource } from '@drms/shared';
import { and, asc, count, eq, inArray, isNull, sql } from 'drizzle-orm';
import { type Actor, type Tx, withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { nextVersion, takeTurns } from '../db/save-guard.ts';
import { customerLocations, deliveryPoints } from '../db/schema/index.ts';
import { writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import type { OpenMapsLink } from '../links/open-maps-link.ts';
import { outdateRoutes } from '../trips/trip-route.ts';

type Point = typeof deliveryPoints.$inferSelect;

/** Closer than this is the same doorstep measured twice. */
const SAME_PLACE_M = 50;
const BATCH = 10;

async function currentLocation(tx: Tx, pointId: string) {
  const [row] = await tx
    .select()
    .from(customerLocations)
    .where(and(eq(customerLocations.pointId, pointId), isNull(customerLocations.replacedAt)));
  return row;
}

/** Makes `location` the one in use and keeps the previous one as history. */
async function replaceLocation(tx: Tx, actor: Actor, point: Point, { lat, lng }: Coordinates, source: LocationSource) {
  const current = await currentLocation(tx, point.id);
  if (current?.lat === lat && current.lng === lng) return;
  if (current) await tx.update(customerLocations).set({ replacedAt: new Date() }).where(eq(customerLocations.id, current.id));
  await tx.insert(customerLocations).values({ orgId: actor.orgId, pointId: point.id, lat, lng, source, createdBy: actor.id });
}

/** Puts the location and the link back as they were before the last change somebody made by hand. */
async function restorePrevious(tx: Tx, actor: Actor, point: Point): Promise<Partial<Point>> {
  if (!point.beforeChange) throw new ApiError('INVALID_TRANSITION', 'Không còn gì để hoàn tác. Mở khách để sửa vị trí.');
  const { locationId, ...link } = point.beforeChange;
  const current = await currentLocation(tx, point.id);
  if (current && current.id !== locationId) {
    await tx.update(customerLocations).set({ replacedAt: new Date() }).where(eq(customerLocations.id, current.id));
    const [previous] = locationId ? await tx.select().from(customerLocations).where(eq(customerLocations.id, locationId)) : [];
    if (previous) await replaceLocation(tx, actor, point, previous, previous.source);
  }
  return { ...link, beforeChange: null };
}

/** Where a link leads, or why that cannot be told, in words. */
export async function readLinkLocation(openLink: OpenMapsLink, link: string) {
  const opened = await openLink(link);
  if (opened.kind === 'unavailable') throw new ApiError('PROVIDER_UNAVAILABLE', 'Chưa mở được link này. Thử lại sau, hoặc dán tọa độ.');
  if (opened.kind === 'unclear') {
    throw new ApiError('QR_UNRESOLVED', 'Link này không chỉ rõ một điểm. Trong Google Maps, nhấn giữ đúng vị trí rồi chia sẻ lại.');
  }
  return opened.location;
}

const settled = { linkState: 'done', linkLat: null, linkLng: null } as const;

/** A person says where the point is. Network calls happen before the transaction starts. */
export async function setLocation(
  db: Db,
  actor: Actor,
  openLink: OpenMapsLink,
  target: { customerId: string; pointId: string },
  { version, value }: LocationInput,
) {
  let given: { location: Coordinates; source: LocationSource; link?: string } | undefined;
  if (value.kind === 'coordinates') given = value;
  if (value.kind === 'link') {
    given = { location: await readLinkLocation(openLink, value.link), source: value.scanned ? 'qr' : 'link', link: value.link };
  }

  await withActor(db, actor, async (tx) => {
    // A route must not be saved with the old place while this one is being written.
    await takeTurns(tx, actor.orgId);
    const mine = and(
      eq(deliveryPoints.orgId, actor.orgId),
      eq(deliveryPoints.customerId, target.customerId),
      eq(deliveryPoints.id, target.pointId),
    );
    const [point] = await tx.select().from(deliveryPoints).where(mine).for('no key update');
    if (!point) throw new ApiError('NOT_FOUND', 'Không tìm thấy địa chỉ này.');
    const next = nextVersion(point, version);
    const undoing = value.kind === 'previous';
    if (!given && !undoing && point.linkState !== 'conflict') {
      throw new ApiError('INVALID_TRANSITION', 'Chỗ này đã được chọn rồi. Tải lại trang để xem.');
    }
    if (value.kind === 'use-link') given = { location: { lat: point.linkLat!, lng: point.linkLng! }, source: 'kiotviet' };
    let change: Partial<Point> = {};
    if (undoing) change = await restorePrevious(tx, actor, point);
    if (given) {
      const { mapsLink, linkState, linkLat, linkLng } = point;
      const locationId = (await currentLocation(tx, point.id))?.id ?? null;
      change = { beforeChange: { locationId, mapsLink, linkState, linkLat, linkLng } };
      await replaceLocation(tx, actor, point, given.location, given.source);
    }
    // A link still waiting to be opened is compared with the new location when its turn comes.
    const link = given?.link ? { ...settled, mapsLink: given.link } : point.linkState === 'waiting' || point.linkState === 'none' ? {} : settled;
    await tx.update(deliveryPoints).set({ ...(!undoing && link), ...change, version: next }).where(eq(deliveryPoints.id, point.id));
    if (given || undoing) await outdateRoutes(tx, actor.orgId, [point.id]);
    await writeAudit(tx, actor, {
      action: 'set-location',
      entityType: 'customer',
      entityId: target.customerId,
      detail: { pointId: point.id, by: value.kind },
    });
  });
}

/** Opens a few waiting links. The phone calls this until none remain, so a lost connection only pauses it. */
export async function resolveWaitingLinks(db: Db, actor: Actor, openLink: OpenMapsLink) {
  const waiting = and(eq(deliveryPoints.orgId, actor.orgId), eq(deliveryPoints.linkState, 'waiting'));
  const batch = await withActor(db, actor, (tx) =>
    tx
      .select({ id: deliveryPoints.id, link: deliveryPoints.mapsLink })
      .from(deliveryPoints)
      .where(waiting)
      .orderBy(sql`${deliveryPoints.linkTriedAt} nulls first`, asc(deliveryPoints.id))
      .limit(BATCH),
  );
  const opened = await Promise.all(batch.map(async ({ id, link }) => ({ id, link, result: await openLink(link ?? '') })));
  // No answer says nothing about the link, so it keeps waiting, behind the ones not tried yet.
  const unanswered = opened.filter(({ result }) => result.kind === 'unavailable').map(({ id }) => id);
  if (unanswered.length) {
    await withActor(db, actor, (tx) => tx.update(deliveryPoints).set({ linkTriedAt: new Date() }).where(inArray(deliveryPoints.id, unanswered)));
  }
  // Stopping when a whole group fails keeps the phone from asking forever.
  if (opened.length && unanswered.length === opened.length) {
    throw new ApiError('PROVIDER_UNAVAILABLE', 'Google Maps đang không trả lời. Khách đã lưu đủ, lấy tọa độ tiếp sau ít phút.');
  }

  return withActor(db, actor, async (tx) => {
    await takeTurns(tx, actor.orgId);
    const totals = { located: 0, failed: 0, conflicts: 0 };
    for (const { id, link, result } of opened) {
      if (result.kind === 'unavailable') continue;
      const [point] = await tx.select().from(deliveryPoints).where(eq(deliveryPoints.id, id)).for('no key update');
      // Someone else handled it, or a newer file brought another link.
      if (!point || point.linkState !== 'waiting' || point.mapsLink !== link) continue;
      const current = await currentLocation(tx, id);
      let change: Partial<Point> = settled;
      if (result.kind !== 'found') {
        if (!current) {
          change = { linkState: 'failed' };
          totals.failed += 1;
        }
      } else if (!current) {
        await replaceLocation(tx, actor, point, result.location, 'kiotviet');
        totals.located += 1;
      } else if (distanceM(current, result.location) > SAME_PLACE_M) {
        change = { linkState: 'conflict', linkLat: result.location.lat, linkLng: result.location.lng };
        totals.conflicts += 1;
      }
      await tx.update(deliveryPoints).set({ ...change, version: point.version + 1 }).where(eq(deliveryPoints.id, id));
    }
    const [left] = await tx.select({ n: count() }).from(deliveryPoints).where(waiting);
    return { ...totals, remaining: left!.n };
  });
}

/** Puts links that could not be read back in the queue. */
export const retryFailedLinks = (tx: Tx, actor: Actor) =>
  tx
    .update(deliveryPoints)
    .set({ linkState: 'waiting' })
    .where(and(eq(deliveryPoints.orgId, actor.orgId), eq(deliveryPoints.linkState, 'failed')));

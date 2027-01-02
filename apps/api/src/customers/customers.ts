import {
  type CustomerDetail,
  type CustomerFilter,
  type CustomerInput,
  type NewCustomerInput,
  distanceM,
  fullAddress,
  PAGE_SIZE,
  wholeAddress,
} from '@drms/shared';
import { and, asc, between, count, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { nextVersion } from '../db/save-guard.ts';
import {
  customerLocations,
  customerPhotos,
  customers,
  deliveryPoints,
  invoices,
  regions,
  warehouses,
} from '../db/schema/index.ts';
import { matches, searchKey } from '../db/search.ts';
import { explainDuplicates } from '../db/unique-violation.ts';
import { changedFields, writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import { fullArea } from '../places/vietnam-places.ts';
import { findRegions } from './find-region.ts';

/** Changes with the photo, so a browser may keep the picture for as long as it likes. */
export const photoStamp = (at: Date | null) => (at ? String(at.getTime()) : null);

const SAME_SHOP_M = 15;
/** Degrees that surely cover SAME_SHOP_M anywhere in Vietnam. */
const NEARBY = 0.0003;

export async function listCustomers(
  tx: Tx,
  actor: Actor,
  { search, filter, offset }: { search: string; filter: CustomerFilter; offset: number },
) {
  const conditions = {
    all: undefined,
    'no-location': isNull(customerLocations.id),
    'check-link': inArray(deliveryPoints.linkState, ['failed', 'conflict']),
    'no-photo': isNull(customerPhotos.customerId),
    archived: undefined,
  };
  const where = and(
    eq(customers.orgId, actor.orgId),
    eq(customers.active, filter !== 'archived'),
    conditions[filter],
    search ? matches(customers.searchKey, search) : undefined,
  );
  const rows = await tx
    .select({
      id: customers.id,
      code: customers.code,
      name: customers.name,
      phone: customers.phone,
      address: customers.address,
      ward: customers.ward,
      regionName: regions.name,
      regionText: customers.regionText,
      locationId: customerLocations.id,
      linkState: deliveryPoints.linkState,
      photoAt: customerPhotos.updatedAt,
      active: customers.active,
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(customers)
    .innerJoin(deliveryPoints, and(eq(deliveryPoints.customerId, customers.id), eq(deliveryPoints.key, '')))
    .leftJoin(customerLocations, and(eq(customerLocations.pointId, deliveryPoints.id), isNull(customerLocations.replacedAt)))
    .leftJoin(customerPhotos, eq(customerPhotos.customerId, customers.id))
    .leftJoin(regions, eq(regions.id, customers.regionId))
    .where(where)
    .orderBy(asc(customers.name), asc(customers.id))
    .limit(PAGE_SIZE)
    .offset(offset);
  const links = await tx
    .select({ state: deliveryPoints.linkState, n: count() })
    .from(deliveryPoints)
    .where(eq(deliveryPoints.orgId, actor.orgId))
    .groupBy(deliveryPoints.linkState);
  const linkCount = (...states: string[]) => links.filter(({ state }) => states.includes(state)).reduce((sum, { n }) => sum + n, 0);
  return {
    items: rows.map(({ total: _total, photoAt, locationId, regionName, regionText, code, ward, ...row }) => ({
      ...row,
      address: fullAddress(row.address, ward),
      code: code ?? '',
      region: regionName ?? regionText,
      hasLocation: locationId !== null,
      photo: photoStamp(photoAt),
    })),
    total: rows[0]?.total ?? 0,
    waitingLinks: linkCount('waiting'),
    checkLinks: linkCount('failed', 'conflict'),
  };
}

export async function readCustomer(tx: Tx, actor: Actor, id: string): Promise<CustomerDetail> {
  const [row] = await tx
    .select({ customer: customers, regionName: regions.name, photoAt: customerPhotos.updatedAt })
    .from(customers)
    .leftJoin(regions, eq(regions.id, customers.regionId))
    .leftJoin(customerPhotos, eq(customerPhotos.customerId, customers.id))
    .where(and(eq(customers.orgId, actor.orgId), eq(customers.id, id)));
  if (!row) throw new ApiError('NOT_FOUND', 'Không tìm thấy khách này.');
  const { customer } = row;
  const points = await tx
    .select({ point: deliveryPoints, location: customerLocations })
    .from(deliveryPoints)
    .leftJoin(customerLocations, and(eq(customerLocations.pointId, deliveryPoints.id), isNull(customerLocations.replacedAt)))
    .where(eq(deliveryPoints.customerId, id))
    .orderBy(asc(deliveryPoints.key), asc(deliveryPoints.address));
  const [depot] = await tx.select().from(warehouses).where(and(eq(warehouses.orgId, actor.orgId), warehouses.active));
  const depotAt = depot?.lat != null && depot.lng != null ? { lat: depot.lat, lng: depot.lng } : null;
  const history = await tx
    .select({ id: invoices.id, code: invoices.code, status: invoices.status, date: invoices.date })
    .from(invoices)
    .where(eq(invoices.customerId, id))
    .orderBy(desc(invoices.date), desc(invoices.code))
    .limit(20);
  const own = points[0]?.location;
  return {
    id,
    code: customer.code ?? '',
    name: customer.name,
    phone: customer.phone,
    address: customer.address,
    ward: customer.ward,
    area: customer.regionText,
    region: row.regionName ?? customer.regionText,
    note: customer.note,
    photo: photoStamp(row.photoAt),
    active: customer.active,
    version: customer.version,
    points: points.map(({ point, location }) => ({
      id: point.id,
      isDefault: point.key === '',
      name: point.key === '' ? customer.name : point.name,
      phone: point.key === '' ? customer.phone : point.phone,
      address: point.key === '' ? fullAddress(customer.address, customer.ward) : point.address,
      location: location && { lat: location.lat, lng: location.lng },
      fromDepotM: location && depotAt ? distanceM(location, depotAt) : null,
      mapsLink: point.mapsLink,
      linkState: point.linkState,
      linkLocation: point.linkLat !== null && point.linkLng !== null ? { lat: point.linkLat, lng: point.linkLng } : null,
      version: point.version,
    })),
    samePlace: own ? await neighbours(tx, actor, id, own) : [],
    invoices: history,
  };
}

async function neighbours(tx: Tx, actor: Actor, id: string, at: { lat: number; lng: number }) {
  const near = await tx
    .select({ id: customers.id, name: customers.name, lat: customerLocations.lat, lng: customerLocations.lng })
    .from(customerLocations)
    .innerJoin(deliveryPoints, and(eq(deliveryPoints.id, customerLocations.pointId), eq(deliveryPoints.key, '')))
    .innerJoin(customers, eq(customers.id, deliveryPoints.customerId))
    .where(
      and(
        eq(customerLocations.orgId, actor.orgId),
        isNull(customerLocations.replacedAt),
        between(customerLocations.lat, at.lat - NEARBY, at.lat + NEARBY),
        between(customerLocations.lng, at.lng - NEARBY, at.lng + NEARBY),
        ne(customers.id, id),
        customers.active,
      ),
    )
    .limit(5);
  return near.filter((other) => distanceM(at, other) <= SAME_SHOP_M).map(({ id: otherId, name }) => ({ id: otherId, name }));
}

/** `id` is chosen by the phone: sending the same form again after a lost answer finds the customer already saved. */
export async function createCustomer(tx: Tx, actor: Actor, { id, ...input }: NewCustomerInput) {
  const [saved] = id
    ? await tx.select({ version: customers.version }).from(customers).where(and(eq(customers.orgId, actor.orgId), eq(customers.id, id)))
    : [];
  return saved ? saveCustomer(tx, actor, { id: id!, version: saved.version }, input) : saveCustomer(tx, actor, null, input, id);
}

export async function saveCustomer(
  tx: Tx,
  actor: Actor,
  target: { id: string; version: number } | null,
  input: CustomerInput,
  newId?: string,
) {
  const { area: typed, ...rest } = input;
  const area = fullArea(typed);
  // Before the customer is locked, because an import takes its turn first too.
  const regionId = (await findRegions(tx, actor.orgId, [{ area, ward: input.ward }]))({ area, ward: input.ward });
  const fields = {
    ...rest,
    regionText: area,
    regionId,
    code: input.code || null,
    searchKey: searchKey({ ...input, address: wholeAddress({ ...input, area }) }),
  };
  const duplicate = { customers_code_unique: 'Mã khách này đã có người dùng. Tìm trong sổ khách theo mã.' };
  if (!target) {
    const [row] = await explainDuplicates(duplicate, () => tx.insert(customers).values({ ...fields, id: newId, orgId: actor.orgId }).returning());
    await tx.insert(deliveryPoints).values({ orgId: actor.orgId, customerId: row!.id });
    await writeAudit(tx, actor, { action: 'create', entityType: 'customer', entityId: row!.id });
    return row!.id;
  }
  const before = await lockCustomer(tx, actor, target.id);
  const version = nextVersion(before, target.version);
  // Customers from before had a region chosen by hand and nothing to find it from.
  if (!fields.regionId && !before.regionText && !before.ward) fields.regionId = before.regionId;
  await explainDuplicates(duplicate, () => tx.update(customers).set({ ...fields, version }).where(eq(customers.id, target.id)));
  const { searchKey: _searchKey, ...visible } = fields;
  await writeAudit(tx, actor, {
    action: 'update',
    entityType: 'customer',
    entityId: target.id,
    detail: { fields: changedFields(before, visible) },
  });
  return target.id;
}

async function lockCustomer(tx: Tx, actor: Actor, id: string) {
  const [row] = await tx
    .select()
    .from(customers)
    .where(and(eq(customers.orgId, actor.orgId), eq(customers.id, id)))
    .for('no key update');
  if (!row) throw new ApiError('NOT_FOUND', 'Không tìm thấy khách này.');
  return row;
}

/** Hides a customer from the book. Nothing is deleted, so old deliveries keep their customer. */
export async function archiveCustomer(tx: Tx, actor: Actor, target: { id: string; version: number }, active: boolean) {
  const before = await lockCustomer(tx, actor, target.id);
  const version = nextVersion(before, target.version);
  const open = and(eq(invoices.customerId, target.id), or(eq(invoices.status, 'waiting'), eq(invoices.status, 'in_trip')));
  if (!active && (await tx.$count(invoices, open))) {
    throw new ApiError('INVALID_TRANSITION', 'Khách này còn hóa đơn chưa giao. Giao hoặc hủy các tờ đó trước.');
  }
  await tx.update(customers).set({ active, version }).where(eq(customers.id, target.id));
  await writeAudit(tx, actor, { action: active ? 'restore' : 'archive', entityType: 'customer', entityId: target.id });
}

/** Customers with these codes that have no photo yet. */
export const listMissingPhotos = (tx: Tx, actor: Actor, codes: string[]) =>
  tx
    .select({ id: customers.id, code: sql<string>`${customers.code}` })
    .from(customers)
    .leftJoin(customerPhotos, eq(customerPhotos.customerId, customers.id))
    .where(and(eq(customers.orgId, actor.orgId), eq(customers.active, true), inArray(customers.code, codes), isNull(customerPhotos.customerId)));

/** Keeps a picture copied from KiotViet, unless there is a photo already. */
export async function saveImportedPhoto(tx: Tx, actor: Actor, id: string, jpeg: Uint8Array) {
  await lockCustomer(tx, actor, id);
  const saved = await tx
    .insert(customerPhotos)
    .values({ customerId: id, jpeg, imported: true, updatedBy: actor.id })
    .onConflictDoNothing()
    .returning({ id: customerPhotos.customerId });
  if (saved.length) await writeAudit(tx, actor, { action: 'set-photo', entityType: 'customer', entityId: id, detail: { imported: true } });
}

export async function savePhoto(tx: Tx, actor: Actor, id: string, jpeg: Uint8Array | null) {
  await lockCustomer(tx, actor, id);
  if (jpeg) {
    const fields = { jpeg, imported: false, updatedBy: actor.id, updatedAt: new Date() };
    await tx
      .insert(customerPhotos)
      .values({ customerId: id, ...fields })
      .onConflictDoUpdate({ target: customerPhotos.customerId, set: fields });
  } else {
    await tx.delete(customerPhotos).where(eq(customerPhotos.customerId, id));
  }
  await writeAudit(tx, actor, { action: jpeg ? 'set-photo' : 'remove-photo', entityType: 'customer', entityId: id });
}

export async function readPhoto(tx: Tx, actor: Actor, id: string) {
  const [row] = await tx
    .select({ jpeg: customerPhotos.jpeg })
    .from(customerPhotos)
    .innerJoin(customers, eq(customers.id, customerPhotos.customerId))
    .where(and(eq(customers.orgId, actor.orgId), eq(customers.id, id)));
  if (!row) throw new ApiError('NOT_FOUND', 'Khách này chưa có ảnh.');
  return row.jpeg;
}

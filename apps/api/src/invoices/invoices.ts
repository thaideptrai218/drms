import {
  addDays,
  fullAddress,
  type InvoiceDetail,
  type InvoiceInput,
  type InvoiceStatus,
  invoiceStatusSchema,
  PAGE_SIZE,
  RECENT_DAYS,
  vietnamDate,
} from '@drms/shared';
import { and, count, desc, eq, gte, inArray, isNull, ne, or, type SQL, sql } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { photoStamp } from '../customers/customers.ts';
import { nextVersion, takeTurns } from '../db/save-guard.ts';
import { customerLocations, customerPhotos, customers, deliveryPoints, invoices, regions } from '../db/schema/index.ts';
import { matches } from '../db/search.ts';
import { explainDuplicates } from '../db/unique-violation.ts';
import { changedFields, writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import { addInvoices, findHolders } from '../trips/trip-invoices.ts';

const selectInvoices = (tx: Tx, where: SQL | undefined) =>
  tx
    .select({
      invoice: invoices,
      customer: { name: customers.name, phone: customers.phone, address: customers.address, ward: customers.ward, regionText: customers.regionText },
      regionName: regions.name,
      point: deliveryPoints,
      locationId: customerLocations.id,
      photoAt: customerPhotos.updatedAt,
    })
    .from(invoices)
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .innerJoin(deliveryPoints, eq(deliveryPoints.id, invoices.pointId))
    .leftJoin(customerLocations, and(eq(customerLocations.pointId, deliveryPoints.id), isNull(customerLocations.replacedAt)))
    .leftJoin(customerPhotos, eq(customerPhotos.customerId, customers.id))
    .leftJoin(regions, eq(regions.id, customers.regionId))
    .where(where)
    .$dynamic();

type Row = Awaited<ReturnType<typeof selectInvoices>>[number];
type Holders = Awaited<ReturnType<typeof findHolders>>;

const toItem = ({ invoice, customer, regionName, point, locationId, photoAt }: Row, holders: Holders) => ({
  id: invoice.id,
  code: invoice.code,
  status: invoice.status,
  date: invoice.date,
  customerId: invoice.customerId,
  name: customer.name,
  region: regionName ?? customer.regionText,
  hasLocation: locationId !== null,
  photo: photoStamp(photoAt),
  otherAddress: point.key === '' ? null : point.address,
  trip: toTrip(holders.get(invoice.id)),
});

const toTrip = (held: ReturnType<Holders['get']>) => (held ? { id: held.trip.id, name: held.trip.name, holder: held.holder } : null);

interface ListQuery {
  search: string;
  status: InvoiceStatus;
  regionId?: string;
  /** Includes invoices older than RECENT_DAYS. */
  all: boolean;
  offset: number;
}

export async function listInvoices(tx: Tx, actor: Actor, { search, status, regionId, all, offset }: ListQuery) {
  const mine = eq(invoices.orgId, actor.orgId);
  const matching = and(
    mine,
    eq(invoices.status, status),
    regionId ? eq(customers.regionId, regionId) : undefined,
    search ? or(matches(invoices.code, search), matches(customers.searchKey, search)) : undefined,
  );
  // Someone who searches knows what they want, however old it is.
  const recent = all || search ? undefined : gte(invoices.date, addDays(vietnamDate(new Date()), -RECENT_DAYS));
  const rows = await selectInvoices(tx, and(matching, recent))
    .orderBy(desc(invoices.date), desc(invoices.code))
    .limit(PAGE_SIZE)
    .offset(offset);
  const countRows = async (where: SQL | undefined) =>
    (await tx.select({ n: count() }).from(invoices).innerJoin(customers, eq(customers.id, invoices.customerId)).where(where))[0]!.n;
  const total = await countRows(and(matching, recent));
  const byStatus = await tx.select({ status: invoices.status, n: count() }).from(invoices).where(mine).groupBy(invoices.status);
  const holders = await findHolders(tx, rows.map(({ invoice }) => invoice.id));
  return {
    items: rows.map((row) => toItem(row, holders)),
    total,
    older: recent ? (await countRows(matching)) - total : 0,
    counts: Object.fromEntries(
      invoiceStatusSchema.options.map((key) => [key, byStatus.find((row) => row.status === key)?.n ?? 0]),
    ) as Record<InvoiceStatus, number>,
  };
}

export async function readInvoice(tx: Tx, actor: Actor, id: string): Promise<InvoiceDetail> {
  const [row] = await selectInvoices(tx, and(eq(invoices.orgId, actor.orgId), eq(invoices.id, id)));
  if (!row) throw new ApiError('NOT_FOUND', 'Không tìm thấy hóa đơn này.');
  const own = row.point.key === '';
  const { name, phone } = own ? row.customer : row.point;
  const address = own ? fullAddress(row.customer.address, row.customer.ward) : row.point.address;
  const { note, source, reason, version } = row.invoice;
  return { ...toItem(row, await findHolders(tx, [id])), note, source, reason, version, recipient: { name, phone, address } };
}

/** The customer's own address; an invoice made by hand is never for another one. */
async function ownPoint(tx: Tx, actor: Actor, customerId: string) {
  const [point] = await tx
    .select({ id: deliveryPoints.id })
    .from(deliveryPoints)
    .innerJoin(customers, eq(customers.id, deliveryPoints.customerId))
    .where(and(eq(customers.orgId, actor.orgId), eq(customers.id, customerId), customers.active, eq(deliveryPoints.key, '')));
  if (!point) throw new ApiError('NOT_FOUND', 'Không tìm thấy khách này. Chọn khách khác.');
  return point.id;
}

const duplicate = (code: string) => ({ invoices_code_unique: `Hóa đơn ${code} đã có rồi. Tìm theo mã trong tab Hóa đơn.` });

export async function createInvoice(tx: Tx, actor: Actor, { tripId, ...input }: InvoiceInput & { tripId?: string | null }) {
  // Before the code is taken, so that an import never waits for us while we wait for it.
  if (tripId) await takeTurns(tx, actor.orgId);
  const pointId = await ownPoint(tx, actor, input.customerId);
  const [row] = await explainDuplicates(duplicate(input.code), () =>
    tx
      .insert(invoices)
      .values({ ...input, pointId, orgId: actor.orgId, source: 'manual', date: vietnamDate(new Date()) })
      .returning({ id: invoices.id }),
  );
  await writeAudit(tx, actor, { action: 'create', entityType: 'invoice', entityId: row!.id });
  if (tripId) await addInvoices(tx, actor, tripId, [{ id: row!.id, from: null }]);
  return row!.id;
}

export async function updateInvoice(tx: Tx, actor: Actor, target: { id: string; version: number }, input: InvoiceInput) {
  const [before] = await tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.orgId, actor.orgId), eq(invoices.id, target.id)))
    .for('no key update');
  if (!before) throw new ApiError('NOT_FOUND', 'Không tìm thấy hóa đơn này.');
  const version = nextVersion(before, target.version);
  if (before.status !== 'waiting') throw new ApiError('INVALID_TRANSITION', 'Chỉ sửa được hóa đơn đang chờ giao.');
  const pointId = input.customerId === before.customerId ? before.pointId : await ownPoint(tx, actor, input.customerId);
  await explainDuplicates(duplicate(input.code), () =>
    tx.update(invoices).set({ ...input, pointId, version }).where(eq(invoices.id, target.id)),
  );
  await writeAudit(tx, actor, {
    action: 'update',
    entityType: 'invoice',
    entityId: target.id,
    detail: { fields: changedFields(before, { ...input }) },
  });
}

/** Invoices in a trip or already delivered are left alone and counted as skipped. */
export async function changeStatus(
  tx: Tx,
  actor: Actor,
  { ids, status, reason }: { ids: string[]; status: 'waiting' | 'not_needed' | 'cancelled'; reason: string },
) {
  const rows = await tx
    .select({ id: invoices.id })
    .from(invoices)
    .where(
      and(
        eq(invoices.orgId, actor.orgId),
        inArray(invoices.id, ids),
        inArray(invoices.status, ['waiting', 'not_needed', 'cancelled']),
        ne(invoices.status, status),
      ),
    )
    .orderBy(invoices.id)
    .for('no key update');
  await tx
    .update(invoices)
    .set({ status, reason: reason || null, replacedBy: null, version: sql`${invoices.version} + 1` })
    .where(inArray(invoices.id, rows.map(({ id }) => id)));
  for (const { id } of rows) {
    await writeAudit(tx, actor, { action: 'change-status', entityType: 'invoice', entityId: id, detail: { status } });
  }
  return { changed: rows.length, skipped: ids.length - rows.length };
}

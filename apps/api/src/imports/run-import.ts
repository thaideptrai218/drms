import { randomUUID } from 'node:crypto';
import { type CustomerRow, type ImportItem, type ImportKind, type ImportOutcome, type ImportSummary, type InvoiceRow, wholeAddress } from '@drms/shared';
import { and, desc, eq, inArray, isNull, notExists, notInArray, sql } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { findRegions } from '../customers/find-region.ts';
import { takeTurns } from '../db/save-guard.ts';
import { customerLocations, customerPhotos, customers, deliveryPoints, imports, invoices, users } from '../db/schema/index.ts';
import { inChunks, searchKey } from '../db/search.ts';
import { explainDuplicates } from '../db/unique-violation.ts';
import { writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import { mayPrepare } from '../trips/trip-access.ts';
import { dropFromTrip, findHolders } from '../trips/trip-invoices.ts';
import { type CustomerEntry, type CustomerFields, mergeSeen, planCustomers } from './plan-customers.ts';
import { type InvoiceEntry, type OtherPoint, planInvoices } from './plan-invoices.ts';

const loadCustomers = (tx: Tx, orgId: string) =>
  tx
    .select({
      id: customers.id,
      code: customers.code,
      name: customers.name,
      phone: customers.phone,
      address: customers.address,
      ward: customers.ward,
      regionId: customers.regionId,
      regionText: customers.regionText,
      note: customers.note,
      active: customers.active,
      seen: customers.seen,
      pointId: deliveryPoints.id,
      mapsLink: deliveryPoints.mapsLink,
      hasLocation: sql<boolean>`${customerLocations.id} is not null`,
    })
    .from(customers)
    .innerJoin(deliveryPoints, and(eq(deliveryPoints.customerId, customers.id), eq(deliveryPoints.key, '')))
    .leftJoin(customerLocations, and(eq(customerLocations.pointId, deliveryPoints.id), isNull(customerLocations.replacedAt)))
    .where(eq(customers.orgId, orgId));

async function loadInvoices(tx: Tx, actor: Actor) {
  const rows = await tx
    .select({
      id: invoices.id,
      code: invoices.code,
      status: invoices.status,
      customerId: invoices.customerId,
      customerName: customers.name,
      pointKey: deliveryPoints.key,
      note: invoices.note,
      date: invoices.date,
      seen: invoices.seen,
      pointId: invoices.pointId,
    })
    .from(invoices)
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .innerJoin(deliveryPoints, eq(deliveryPoints.id, invoices.pointId))
    .where(eq(invoices.orgId, actor.orgId));
  const holders = await findHolders(tx, rows.filter(({ status }) => status === 'in_trip').map(({ id }) => id));
  return rows.map((row) => {
    const held = holders.get(row.id);
    return { ...row, trip: held && mayPrepare(actor, held.trip) ? { name: held.trip.name, holder: held.holder } : null };
  });
}

/** What a customer file would do. Writes nothing. */
export const previewCustomers = async (tx: Tx, actor: Actor, rows: readonly CustomerRow[]) =>
  planCustomers(rows, await loadCustomers(tx, actor.orgId));

/** What an invoice file would do. Writes nothing. */
export const previewInvoices = async (tx: Tx, actor: Actor, rows: readonly InvoiceRow[], answers?: Record<string, boolean>) =>
  planInvoices(
    rows,
    {
      invoices: await loadInvoices(tx, actor),
      customers: await loadCustomers(tx, actor.orgId),
    },
    answers,
  );

interface NewCustomer extends CustomerFields {
  mapsLink: string;
}

const placeOf = ({ regionText, ward }: Pick<CustomerFields, 'regionText' | 'ward'>) => ({ area: regionText, ward });
const keyOf = (fields: Omit<CustomerFields, 'note' | 'code'> & { code: string | null }) =>
  searchKey({ ...fields, address: wholeAddress({ ...fields, area: fields.regionText }) });

async function insertCustomers(tx: Tx, orgId: string, importId: string, list: readonly NewCustomer[]) {
  const regionOf = await findRegions(tx, orgId, list.map(placeOf));
  const rows = list.map(({ mapsLink, ...fields }) => ({
    customer: { ...fields, regionId: regionOf(placeOf(fields)), id: randomUUID(), orgId, importId, searchKey: keyOf(fields), seen: mergeSeen(null, { ...fields, mapsLink }) },
    mapsLink,
  }));
  await inChunks(rows, (chunk) => tx.insert(customers).values(chunk.map(({ customer }) => customer)));
  await inChunks(rows, (chunk) =>
    tx.insert(deliveryPoints).values(
      chunk.map(({ customer, mapsLink }) => ({
        orgId,
        customerId: customer.id,
        mapsLink: mapsLink || null,
        linkState: mapsLink ? ('waiting' as const) : ('none' as const),
      })),
    ),
  );
}

async function record(tx: Tx, actor: Actor, importId: string, kind: ImportKind, fileName: string, items: readonly ImportItem[], newCustomers: number) {
  const counts: Partial<Record<ImportOutcome, number>> = {};
  for (const { outcome } of items) counts[outcome] = (counts[outcome] ?? 0) + 1;
  const kept = items.filter((item) => item.outcome !== 'unchanged' || item.warnings.length > 0);
  await tx.insert(imports).values({ id: importId, orgId: actor.orgId, kind, fileName, counts, newCustomers, items: kept, createdBy: actor.id });
  await writeAudit(tx, actor, { action: 'import', entityType: 'import', entityId: importId, detail: { kind, counts } });
}

const BUSY = 'Có người vừa tạo cùng mã này. Chọn lại file để xem trước lần nữa.';
const taken = { customers_code_unique: BUSY, invoices_code_unique: BUSY };

/** Keeps people from changing these customers between the decision and the writing. */
const lockCustomers = (tx: Tx, orgId: string, codes: string[]) =>
  tx
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.orgId, orgId), inArray(customers.code, [...new Set(codes)])))
    .orderBy(customers.id)
    .for('no key update');

export async function importCustomers(tx: Tx, actor: Actor, fileName: string, rows: readonly CustomerRow[]): Promise<string> {
  // Two files at once could both decide that a customer is new.
  await takeTurns(tx, actor.orgId);
  await lockCustomers(tx, actor.orgId, rows.map(({ code }) => code.toUpperCase()));
  const entries: CustomerEntry[] = await previewCustomers(tx, actor, rows);
  const known = new Map((await loadCustomers(tx, actor.orgId)).map((customer) => [customer.id, customer]));
  const importId = randomUUID();
  const created = entries.flatMap(({ create }) => (create ? [create] : []));
  await record(tx, actor, importId, 'customers', fileName, entries.map(({ item }) => item), created.length);
  await explainDuplicates(taken, () => insertCustomers(tx, actor.orgId, importId, created));

  const moved = entries.flatMap(({ update }) =>
    update && (update.fields.regionText !== undefined || update.fields.ward !== undefined) ? [placeOf({ ...known.get(update.id)!, ...update.fields })] : [],
  );
  const regionOf = await findRegions(tx, actor.orgId, moved);
  const changed = entries.flatMap(({ update, seen }) => {
    if (!seen) return [];
    const before = known.get(seen.id)!;
    if (!update && sameSeen(before.seen, seen.values)) return [];
    const { name, phone, address, ward, regionText, note, code } = { ...before, ...update?.fields };
    const moves = regionText !== before.regionText || ward !== before.ward;
    return [
      {
        ...{ id: seen.id, name, phone, address, ward, note, seen: seen.values, region_text: regionText },
        region_id: moves ? regionOf(placeOf({ regionText, ward })) : before.regionId,
        search_key: keyOf({ name, phone, address, ward, regionText, code }),
        step: update ? 1 : 0,
      },
    ];
  });
  // One statement for many rows: a round trip for each would take minutes with a large file.
  await inChunks(changed, (chunk) =>
    tx.execute(sql`
      update customers c
      set name = v.name, phone = v.phone, address = v.address, ward = v.ward, note = v.note, seen = v.seen, region_id = v.region_id,
        region_text = v.region_text, search_key = v.search_key, version = c.version + v.step, updated_at = now()
      from jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb) as v(id uuid, name text, phone text, address text, ward text, note text,
        seen jsonb, region_id uuid, region_text text, search_key text, step int)
      where c.id = v.id`),
  );
  const links = entries.flatMap(({ update }) => (update?.mapsLink ? [{ id: known.get(update.id)!.pointId, link: update.mapsLink }] : []));
  await inChunks(links, (chunk) =>
    tx.execute(sql`
      update delivery_points p
      set maps_link = v.link, link_state = 'waiting', link_lat = null, link_lng = null, link_tried_at = null, version = p.version + 1
      from jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb) as v(id uuid, link text)
      where p.id = v.id`),
  );
  return importId;
}

/** Column order of jsonb differs from ours, so the values are compared one by one. */
const sameSeen = <Seen extends object>(a: Seen | null, b: Seen) =>
  a !== null && (Object.keys(b) as (keyof Seen)[]).every((key) => a[key] === b[key]);

export async function importInvoices(
  tx: Tx,
  actor: Actor,
  fileName: string,
  rows: readonly InvoiceRow[],
  answers: Record<string, boolean>,
): Promise<string> {
  const mine = eq(invoices.orgId, actor.orgId);
  await takeTurns(tx, actor.orgId);
  await lockCustomers(tx, actor.orgId, rows.map(({ customerCode }) => customerCode.toUpperCase()));
  await tx
    .select({ id: invoices.id })
    .from(invoices)
    .where(and(mine, inArray(invoices.status, ['waiting', 'not_needed', 'in_trip'])))
    .orderBy(invoices.id)
    .for('no key update');
  const entries: InvoiceEntry[] = await previewInvoices(tx, actor, rows, answers);
  const importId = randomUUID();
  const newCustomers = entries.flatMap(({ newCustomer }) => (newCustomer ? [{ ...newCustomer, mapsLink: '' }] : []));
  await record(tx, actor, importId, 'invoices', fileName, entries.map(({ item }) => item), newCustomers.length);
  await explainDuplicates(taken, () => insertCustomers(tx, actor.orgId, importId, newCustomers));

  const byCode = new Map((await loadCustomers(tx, actor.orgId)).map((customer) => [customer.code, customer]));
  const before = new Map((await loadInvoices(tx, actor)).map((invoice) => [invoice.id, invoice]));
  const targets = entries.flatMap(({ create, update }) => create ?? update ?? []);
  const points = await saveOtherPoints(
    tx,
    actor.orgId,
    targets.flatMap(({ point, customerCode }) => (point ? [{ ...point, customerId: byCode.get(customerCode)!.id }] : [])),
  );
  const place = (customerCode: string, point: OtherPoint | null) => {
    const customer = byCode.get(customerCode)!;
    return { customerId: customer.id, pointId: point ? points.get(`${customer.id} ${point.key}`)! : customer.pointId };
  };

  // Goods for a hidden customer bring the customer back into the book.
  const used = new Set(entries.flatMap(({ create, update }) => (create ? [create.customerCode] : update?.customerChanges ? [update.customerCode] : [])));
  const hidden = [...used].map((code) => byCode.get(code)!).filter(({ active }) => !active);
  if (hidden.length) {
    await tx
      .update(customers)
      .set({ active: true, version: sql`${customers.version} + 1` })
      .where(inArray(customers.id, hidden.map(({ id }) => id)));
  }

  await explainDuplicates(taken, () =>
    inChunks(
      entries.flatMap(({ create, seen }) => (create ? [{ ...create, seen: seen!.values }] : [])),
      (chunk) =>
        tx.insert(invoices).values(
          chunk.map(({ customerCode, point, ...fields }) => ({
            ...fields,
            ...place(customerCode, point),
            orgId: actor.orgId,
            importId,
            source: 'kiotviet' as const,
          })),
        ),
    ),
  );

  const changed = entries.flatMap(({ update, seen }) => {
    if (!seen?.id) return [];
    const old = before.get(seen.id)!;
    if (!update && sameSeen(old.seen, seen.values)) return [];
    const { customerId, pointId } = update?.point === undefined ? old : place(update.customerCode, update.point);
    return [
      {
        ...{ id: seen.id, customer_id: customerId, point_id: pointId, seen: seen.values },
        ...{ note: update?.note ?? old.note, date: update?.date ?? old.date, step: update ? 1 : 0 },
      },
    ];
  });
  await inChunks(changed, (chunk) =>
    tx.execute(sql`
      update invoices i
      set customer_id = v.customer_id, point_id = v.point_id, note = v.note, date = v.date, seen = v.seen,
        version = i.version + v.step, updated_at = now()
      from jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb) as v(id uuid, customer_id uuid, point_id uuid, note text, date date, seen jsonb, step int)
      where i.id = v.id and i.status = 'waiting'`),
  );

  // First, because only an invoice outside a trip can be cancelled.
  const newerThan = new Map(entries.flatMap(({ replaces, item }) => (replaces ? [[replaces, item.code] as const] : [])));
  for (const { leavesTrip, successor } of entries) {
    if (!leavesTrip) continue;
    // A correction may itself be corrected further down the file; only the last one is delivered.
    let code = successor;
    while (code && newerThan.has(code)) code = newerThan.get(code);
    const [correction] = code
      ? await tx.select({ id: invoices.id }).from(invoices).where(and(mine, eq(invoices.code, code), eq(invoices.status, 'waiting')))
      : [];
    await dropFromTrip(tx, actor, leavesTrip, correction?.id);
  }

  const cancelled = entries.flatMap(({ cancelId }) => (cancelId ? [cancelId] : []));
  if (cancelled.length) {
    await tx
      .update(invoices)
      .set({ status: 'cancelled', reason: 'Đã hủy trên KiotViet', version: sql`${invoices.version} + 1` })
      .where(and(inArray(invoices.id, cancelled), inArray(invoices.status, ['waiting', 'not_needed'])));
  }
  for (const { replaces, item } of entries) {
    if (!replaces) continue;
    const [newer] = await tx.select({ id: invoices.id }).from(invoices).where(and(mine, eq(invoices.code, item.code)));
    await tx
      .update(invoices)
      .set({ status: 'cancelled', reason: `Thay bằng ${item.code}`, replacedBy: newer!.id, version: sql`${invoices.version} + 1` })
      .where(and(mine, eq(invoices.code, replaces), eq(invoices.status, 'waiting')));
  }
  return importId;
}

/** Returns point ids by "customer key". A known address keeps its location and takes the newest name and phone. */
async function saveOtherPoints(tx: Tx, orgId: string, list: readonly (OtherPoint & { customerId: string })[]) {
  const unique = new Map(list.map((point) => [`${point.customerId} ${point.key}`, point]));
  const ids = new Map<string, string>();
  await inChunks([...unique.values()], async (chunk) => {
    const saved = await tx
      .insert(deliveryPoints)
      .values(chunk.map((point) => ({ ...point, orgId })))
      .onConflictDoUpdate({
        target: [deliveryPoints.customerId, deliveryPoints.key],
        set: { name: sql`excluded.name`, phone: sql`excluded.phone` },
      })
      .returning({ id: deliveryPoints.id, customerId: deliveryPoints.customerId, key: deliveryPoints.key });
    for (const { id, customerId, key } of saved) ids.set(`${customerId} ${key}`, id);
  });
  return ids;
}

export async function listImports(tx: Tx, actor: Actor, only?: { id: string } | { kind: ImportKind }): Promise<ImportSummary[]> {
  const rows = await tx
    .select({
      id: imports.id,
      kind: imports.kind,
      fileName: imports.fileName,
      counts: imports.counts,
      newCustomers: imports.newCustomers,
      createdAt: imports.createdAt,
      undoneAt: imports.undoneAt,
      by: users.name,
    })
    .from(imports)
    .innerJoin(users, eq(users.id, imports.createdBy))
    .where(
      and(
        eq(imports.orgId, actor.orgId),
        only && 'id' in only ? eq(imports.id, only.id) : undefined,
        only && 'kind' in only ? eq(imports.kind, only.kind) : undefined,
      ),
    )
    .orderBy(desc(imports.createdAt))
    .limit(20);
  return rows.map(({ createdAt, undoneAt, ...row }) => ({ ...row, at: createdAt.toISOString(), undone: undoneAt !== null }));
}

export async function importItems(tx: Tx, actor: Actor, id: string): Promise<ImportItem[]> {
  const [row] = await tx.select({ items: imports.items }).from(imports).where(and(eq(imports.orgId, actor.orgId), eq(imports.id, id)));
  if (!row) throw new ApiError('NOT_FOUND', 'Không tìm thấy lần nhập này.');
  return row.items;
}

/**
 * Takes back what an import created, as long as nobody has used or changed it since. Changes the
 * import made to older records stay, and the screen says so.
 */
export async function undoImport(tx: Tx, actor: Actor, id: string) {
  await takeTurns(tx, actor.orgId);
  const [found] = await tx
    .select({ undoneAt: imports.undoneAt, kind: imports.kind, createdBy: imports.createdBy })
    .from(imports)
    .where(and(eq(imports.orgId, actor.orgId), eq(imports.id, id)));
  if (!found) throw new ApiError('NOT_FOUND', 'Không tìm thấy lần nhập này.');
  if (actor.role === 'driver' && found.createdBy !== actor.id) {
    throw new ApiError('FORBIDDEN', 'Chỉ hoàn tác được lần nhập của mình. Nhờ kho hoặc quản trị làm giúp.');
  }
  if (found.undoneAt) throw new ApiError('INVALID_TRANSITION', 'Lần nhập này đã được hoàn tác.');

  const own = await tx
    .select({ id: invoices.id, status: invoices.status, version: invoices.version, replacedBy: invoices.replacedBy })
    .from(invoices)
    .where(eq(invoices.importId, id))
    .for('update');
  const doomed = new Set(own.filter(({ status, version }) => status === 'waiting' && version === 1).map((invoice) => invoice.id));
  // One file can hold an invoice and its corrections; being replaced within the import is not "used".
  for (let size = -1; size !== doomed.size; ) {
    size = doomed.size;
    for (const { id: old, version, replacedBy } of own) if (version === 2 && replacedBy && doomed.has(replacedBy)) doomed.add(old);
  }
  if (doomed.size) {
    const ids = [...doomed];
    await tx
      .update(invoices)
      .set({ status: 'waiting', reason: null, replacedBy: null, version: sql`${invoices.version} + 1` })
      .where(and(inArray(invoices.replacedBy, ids), notInArray(invoices.id, ids)));
    await tx.delete(invoices).where(inArray(invoices.id, ids));
  }

  const unusedCustomers = await tx
    .delete(customers)
    .where(
      and(
        eq(customers.importId, id),
        eq(customers.version, 1),
        notExists(tx.select({ id: invoices.id }).from(invoices).where(eq(invoices.customerId, customers.id))),
        // Pictures copied from KiotViet go with the customer; a photo taken here is work worth keeping.
        notExists(
          tx
            .select({ id: customerPhotos.customerId })
            .from(customerPhotos)
            .where(and(eq(customerPhotos.customerId, customers.id), eq(customerPhotos.imported, false))),
        ),
        // A location someone took on the spot is work worth keeping.
        notExists(
          tx
            .select({ id: customerLocations.id })
            .from(customerLocations)
            .innerJoin(deliveryPoints, eq(deliveryPoints.id, customerLocations.pointId))
            .where(and(eq(deliveryPoints.customerId, customers.id), sql`${customerLocations.source} <> 'kiotviet'`)),
        ),
      ),
    )
    .returning({ id: customers.id });

  const [invoicesLeft, customersLeft] = [
    await tx.$count(invoices, eq(invoices.importId, id)),
    await tx.$count(customers, eq(customers.importId, id)),
  ];
  await tx.update(imports).set({ undoneAt: new Date() }).where(eq(imports.id, id));
  const result =
    found.kind === 'invoices' ? { removed: doomed.size, kept: invoicesLeft } : { removed: unusedCustomers.length, kept: customersLeft };
  await writeAudit(tx, actor, { action: 'undo-import', entityType: 'import', entityId: id, detail: result });
  return result;
}

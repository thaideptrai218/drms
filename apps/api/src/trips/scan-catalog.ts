import { addDays, fullAddress, type ScanCatalog, vietnamDate } from '@drms/shared';
import { and, desc, eq, gte, inArray, isNull, or } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { photoStamp } from '../customers/customers.ts';
import { customerLocations, customerPhotos, customers, deliveryPoints, invoices, regions } from '../db/schema/index.ts';
import { countAttempts } from '../delivery/results.ts';
import { mayPrepare } from './trip-access.ts';
import { findHolders } from './trip-invoices.ts';

/** Long enough to explain an old paper that turns up again. */
const CLOSED_DAYS = 30;

/** Everything the phone needs to fill a trip: who lives where, and what waits for them. */
export async function readScanCatalog(tx: Tx, actor: Actor): Promise<ScanCatalog> {
  const points = await tx
    .select({
      point: deliveryPoints,
      customer: customers,
      regionName: regions.name,
      location: customerLocations,
      photoAt: customerPhotos.updatedAt,
    })
    .from(deliveryPoints)
    .innerJoin(customers, eq(customers.id, deliveryPoints.customerId))
    .leftJoin(customerLocations, and(eq(customerLocations.pointId, deliveryPoints.id), isNull(customerLocations.replacedAt)))
    .leftJoin(customerPhotos, eq(customerPhotos.customerId, customers.id))
    .leftJoin(regions, eq(regions.id, customers.regionId))
    .where(and(eq(deliveryPoints.orgId, actor.orgId), customers.active));
  const rows = await tx
    .select({ id: invoices.id, code: invoices.code, status: invoices.status, date: invoices.date, pointId: invoices.pointId, deliverOn: invoices.deliverOn })
    .from(invoices)
    .where(
      and(
        eq(invoices.orgId, actor.orgId),
        or(inArray(invoices.status, ['waiting', 'in_trip']), gte(invoices.date, addDays(vietnamDate(new Date()), -CLOSED_DAYS))),
      ),
    )
    .orderBy(desc(invoices.date), desc(invoices.code));
  const holders = await findHolders(tx, rows.filter(({ status }) => status === 'in_trip').map(({ id }) => id));
  const attempts = await countAttempts(tx, rows.filter(({ status }) => status === 'waiting').map(({ id }) => id));
  return {
    points: points.map(({ point, customer, regionName, location, photoAt }) => {
      const own = point.key === '';
      return {
        id: point.id,
        customerId: customer.id,
        isDefault: own,
        name: own ? customer.name : point.name || customer.name,
        phone: own ? customer.phone : point.phone,
        address: own ? fullAddress(customer.address, customer.ward) : point.address,
        region: regionName ?? customer.regionText,
        photo: photoStamp(photoAt),
        link: point.mapsLink,
        location: location && { lat: location.lat, lng: location.lng },
        version: point.version,
      };
    }),
    invoices: rows.map((invoice) => {
      const held = holders.get(invoice.id);
      return {
        ...invoice,
        failed: attempts.get(invoice.id)?.failed ?? null,
        postponed: attempts.get(invoice.id)?.postponed ?? 0,
        trip: held
          ? { id: held.trip.id, name: held.trip.name, holder: held.holder, status: held.trip.status, canTake: mayPrepare(actor, held.trip) }
          : null,
      };
    }),
  };
}

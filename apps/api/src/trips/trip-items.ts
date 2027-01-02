import type { TripInvoice } from '@drms/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Tx } from '../auth/with-actor.ts';
import { photoStamp } from '../customers/customers.ts';
import { customerLocations, customerPhotos, customers, deliveryPoints, invoices, regions, tripInvoices, warehouses } from '../db/schema/index.ts';

/** Invoices in a trip now, in the order they were added, with whom they are for and where. */
export async function readItems(tx: Tx, tripId: string): Promise<TripInvoice[]> {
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
    .where(and(eq(tripInvoices.tripId, tripId), isNull(tripInvoices.removedAt)))
    .orderBy(asc(tripInvoices.addedAt), asc(invoices.code));
  return rows.map(({ invoice, customer, point, regionName, location, photoAt }) => {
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
}

/** The warehouse every trip starts from and returns to. */
export async function readDepot(tx: Tx, orgId: string) {
  const [row] = await tx.select().from(warehouses).where(and(eq(warehouses.orgId, orgId), warehouses.active));
  if (!row) return null;
  return { name: row.name, location: row.lat !== null && row.lng !== null ? { lat: row.lat, lng: row.lng } : null };
}

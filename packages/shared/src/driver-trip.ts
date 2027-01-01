import { z } from 'zod';
import { coordinatesSchema } from './coordinates.ts';
import { invoiceResultSchema, isSettled, type Results } from './delivery-events.ts';
import { tripStatusSchema } from './trips.ts';

export const driverStopSchema = z.object({
  pointId: z.uuid(),
  customerId: z.uuid(),
  name: z.string(),
  phone: z.string(),
  address: z.string(),
  region: z.string(),
  photo: z.string().nullable(),
  /** Written about the customer, such as "back gate". */
  note: z.string(),
  location: coordinatesSchema,
  invoices: z.array(z.object({ id: z.uuid(), code: z.string(), note: z.string() })),
});
export type DriverStop = z.infer<typeof driverStopSchema>;

/** Everything needed to drive a trip without a network. */
export const driverTripSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  date: z.iso.date(),
  status: tripStatusSchema,
  /** Trip version, needed to start it. */
  version: z.int(),
  /** Number of the route decision this order comes from. */
  routeNo: z.int(),
  depot: z.object({ name: z.string(), location: coordinatesSchema }),
  /** In the order they are driven. */
  stops: z.array(driverStopSchema),
  /** "Again at the end" events whose stop already has its place in this order. */
  placed: z.array(z.uuid()),
  results: z.record(z.uuid(), invoiceResultSchema),
  /** The driver's own trips that have not left, to which stops can be postponed. */
  ahead: z.array(z.object({ id: z.uuid(), name: z.string(), date: z.iso.date(), regions: z.array(z.string()) })),
});
export type DriverTrip = z.infer<typeof driverTripSchema>;

export const reorderInputSchema = z.object({
  routeNo: z.int(),
  /** Every stop of the trip once, finished ones included. */
  order: z.array(z.uuid()).min(1).max(300),
  placed: z.array(z.uuid()).max(300),
  source: z.enum(['google', 'manual']),
});

export const completeInputSchema = z.object({
  /** Invoices the person saw as not done, so that nobody closes over a result they did not see. */
  open: z.array(z.uuid()).max(300),
});

/**
 * Stops still to visit. A stop to try again goes to the end, until somebody gives it a place: that
 * is known by the event and not by the time, because clocks of phones are wrong.
 */
export function remainingStops({ stops, placed }: Pick<DriverTrip, 'stops' | 'placed'>, results: Results): DriverStop[] {
  const inPlace: DriverStop[] = [];
  const again: { stop: DriverStop; at: string }[] = [];
  for (const stop of stops) {
    const open = stop.invoices.filter(({ id }) => !isSettled(results[id]));
    if (!open.length) continue;
    const moved = open.map(({ id }) => results[id]).filter((result) => result?.outcome === 'retry_end' && !placed.includes(result.eventId));
    if (moved.length < open.length) inPlace.push(stop);
    else again.push({ stop, at: moved.reduce((latest, result) => (result!.at > latest ? result!.at : latest), '') });
  }
  again.sort((a, b) => a.at.localeCompare(b.at));
  return [...inPlace, ...again.map(({ stop }) => stop)];
}

/** Counts invoices, never stops. */
export function countResults(stops: readonly DriverStop[], results: Results) {
  const count = { total: 0, delivered: 0, open: 0, back: 0 };
  for (const { id } of stops.flatMap(({ invoices }) => invoices)) {
    count.total += 1;
    if (!isSettled(results[id])) count.open += 1;
    else if (results[id]!.outcome === 'delivered') count.delivered += 1;
    else count.back += 1;
  }
  return count;
}

/** Google Maps finds the way from wherever the phone is. Needs no key. */
export const navigationUrl = ({ lat, lng }: { lat: number; lng: number }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;

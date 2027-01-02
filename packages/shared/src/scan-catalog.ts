import { z } from 'zod';
import { type Coordinates, coordinatesSchema, parseCoordinates, splitCoordinates } from './coordinates.ts';
import { invoiceStatusSchema } from './customers.ts';
import { FAIL_REASONS } from './delivery-events.ts';
import { distanceM, normalizeMapsLink, parseMapsUrl } from './maps-url.ts';
import { tripStatusSchema } from './trips.ts';
import { versionedSchema } from './version.ts';

/** A place to deliver to, with what is needed to recognize it from a code on paper. */
export const catalogPointSchema = z.object({
  id: z.uuid(),
  customerId: z.uuid(),
  /** False for an address that came with an invoice. */
  isDefault: z.boolean(),
  name: z.string(),
  phone: z.string(),
  address: z.string(),
  region: z.string(),
  photo: z.string().nullable(),
  link: z.string().nullable(),
  location: coordinatesSchema.nullable(),
  ...versionedSchema.shape,
});
export type CatalogPoint = z.infer<typeof catalogPointSchema>;

export const catalogInvoiceSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  status: invoiceStatusSchema,
  date: z.iso.date(),
  pointId: z.uuid(),
  /** Who has it now; only the name is told to people who may not open the trip. */
  trip: z.object({ id: z.uuid(), name: z.string(), holder: z.string(), status: tripStatusSchema, canTake: z.boolean() }).nullable(),
  /** The day the customer asked for instead. */
  deliverOn: z.iso.date().nullable().default(null),
  /** Earlier attempts that failed. */
  failed: z.object({ times: z.int(), reason: z.enum(FAIL_REASONS) }).nullable().default(null),
  /** How often a driver left it for another day. */
  postponed: z.int().default(0),
});
export type CatalogInvoice = z.infer<typeof catalogInvoiceSchema>;

/** Kept on the phone while scanning, so that a known code is recognized without a network. */
export const scanCatalogSchema = z.object({
  points: z.array(catalogPointSchema),
  /** Everything still to be delivered, and what was closed lately. */
  invoices: z.array(catalogInvoiceSchema),
});
export type ScanCatalog = z.infer<typeof scanCatalogSchema>;

export type ScannedCode =
  /** The bank transfer code printed on the same paper. */
  | { kind: 'payment' }
  | { kind: 'link'; link: string }
  | { kind: 'coordinates'; location: Coordinates }
  | { kind: 'other' };

/** The code on an invoice holds the customer's note from KiotViet: a link or coordinates, maybe among other words. */
export function readScannedCode(text: string): ScannedCode {
  const code = text.trim();
  // Every EMV payment code, VietQR included, starts with its version.
  if (/^000201/.test(code)) return { kind: 'payment' };
  const location = parseCoordinates(code.replace(/^geo:/i, ''));
  if (location) return { kind: 'coordinates', location };
  const link = /https?:\/\/\S+/i.exec(code)?.[0];
  if (link && parseMapsUrl(link).kind !== 'not-maps') return { kind: 'link', link };
  const written = splitCoordinates(code).location;
  return written ? { kind: 'coordinates', location: written } : { kind: 'other' };
}

/** Two measurements of one doorstep are rarely further apart than this. */
export const SAME_PLACE_M = 50;

export interface PointMatch {
  point: CatalogPoint;
  /** Missing when the link itself was recognized. */
  awayM?: number;
}

/** Places whose saved link is exactly this one. Needs no network. */
export function findByLink({ points }: ScanCatalog, link: string): PointMatch[] {
  const wanted = normalizeMapsLink(link);
  return points.filter((point) => point.link && normalizeMapsLink(point.link) === wanted).map((point) => ({ point }));
}

/** Places around a location, nearest first. */
export const findNear = ({ points }: ScanCatalog, location: Coordinates): PointMatch[] =>
  points
    .flatMap((point) => {
      const awayM = point.location ? distanceM(point.location, location) : Infinity;
      return awayM <= SAME_PLACE_M ? [{ point, awayM }] : [];
    })
    .sort((a, b) => a.awayM - b.awayM);

/**
 * The invoices of a scanned place, seen from the trip being filled. The paper carries the customer's
 * own code even when the goods go elsewhere, so those invoices are included.
 */
export function sortInvoices({ invoices, points }: ScanCatalog, point: Pick<CatalogPoint, 'id' | 'customerId' | 'isDefault'>, tripId: string) {
  const places = new Set([point.id, ...(point.isDefault ? points.filter(({ customerId }) => customerId === point.customerId).map(({ id }) => id) : [])]);
  const here = invoices
    .filter(({ pointId }) => places.has(pointId)).sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code));
  return {
    waiting: here.filter(({ status }) => status === 'waiting'),
    inThisTrip: here.filter(({ status, trip }) => status === 'in_trip' && trip?.id === tripId),
    elsewhere: here.filter(({ status, trip }) => status === 'in_trip' && trip?.id !== tripId),
    closed: here.filter(({ status }) => status !== 'waiting' && status !== 'in_trip'),
  };
}

export const openLinkInputSchema = z.object({ link: z.string().trim().max(2_000) });

import { z } from 'zod';
import { coordinatesSchema } from './coordinates.ts';
import { readPhone } from './phone.ts';
import { versionedSchema } from './version.ts';

const optional = (label: string, max: number) => z.string().trim().max(max, `Phần ${label} dài tối đa ${max} ký tự.`);

export const customerInputSchema = z.object({
  /** Code in KiotViet; empty for a customer added by hand. */
  code: optional('mã', 50).toUpperCase(),
  name: z.string().trim().min(1, 'Nhập tên khách.').max(200, 'Phần tên dài tối đa 200 ký tự.'),
  phone: optional('điện thoại', 50).transform((text) => readPhone(text).phone),
  /** House number, street, hamlet. */
  address: optional('địa chỉ', 500),
  ward: optional('phường, xã', 100),
  /** The province, with the former district where KiotViet still says so: "Hòa Bình - Huyện Tân Lạc". */
  area: optional('tỉnh, thành phố', 200),
  note: optional('ghi chú', 1_000),
});
export type CustomerInput = z.infer<typeof customerInputSchema>;

/** The phone may choose the id, so that sending the form twice adds one customer. */
export const newCustomerInputSchema = customerInputSchema.extend({ id: z.uuid().optional() });
export type NewCustomerInput = z.infer<typeof newCustomerInputSchema>;

/** Where a coordinate came from. */
export const LOCATION_SOURCES = ['kiotviet', 'link', 'phone', 'typed', 'qr'] as const;
export type LocationSource = (typeof LOCATION_SOURCES)[number];

/** Progress of the Google Maps link found in KiotViet. */
export const linkStateSchema = z.enum(['none', 'waiting', 'done', 'failed', 'conflict']);
export type LinkState = z.infer<typeof linkStateSchema>;

export const customerListItemSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  phone: z.string(),
  address: z.string(),
  region: z.string(),
  hasLocation: z.boolean(),
  linkState: linkStateSchema,
  /** Changes whenever the photo does; null without a photo. */
  photo: z.string().nullable(),
  active: z.boolean(),
});
export type CustomerListItem = z.infer<typeof customerListItemSchema>;

export const CUSTOMER_FILTERS = ['all', 'no-location', 'check-link', 'no-photo', 'archived'] as const;
export type CustomerFilter = (typeof CUSTOMER_FILTERS)[number];

export const PAGE_SIZE = 50;

export const customerListSchema = z.object({
  items: z.array(customerListItemSchema),
  /** Matches of the current search and filter. */
  total: z.int(),
  /** Links from KiotViet still to be opened. */
  waitingLinks: z.int(),
  /** Links that could not be read or point somewhere else than the saved location. */
  checkLinks: z.int(),
});

export const deliveryPointSchema = z.object({
  id: z.uuid(),
  /** The customer's own address; the others come from invoices sent to another address. */
  isDefault: z.boolean(),
  name: z.string(),
  phone: z.string(),
  address: z.string(),
  location: coordinatesSchema.nullable(),
  fromDepotM: z.int().nullable(),
  mapsLink: z.string().nullable(),
  linkState: linkStateSchema,
  /** Set when the KiotViet link points somewhere else than `location`. */
  linkLocation: coordinatesSchema.nullable(),
  ...versionedSchema.shape,
});
export type DeliveryPoint = z.infer<typeof deliveryPointSchema>;

export const invoiceStatusSchema = z.enum(['waiting', 'in_trip', 'delivered', 'cancelled', 'not_needed']);
export type InvoiceStatus = z.infer<typeof invoiceStatusSchema>;
export const INVOICE_STATUS: Record<InvoiceStatus, string> = {
  waiting: 'Chờ giao',
  in_trip: 'Trong chuyến',
  delivered: 'Đã giao',
  cancelled: 'Đã hủy',
  not_needed: 'Không cần giao',
};

export const customerDetailSchema = customerInputSchema.extend({
  id: z.uuid(),
  phone: z.string(),
  /** Found from the area and the ward. */
  region: z.string(),
  photo: z.string().nullable(),
  active: z.boolean(),
  points: z.array(deliveryPointSchema),
  /** Other customers within a few steps of this one: maybe the same shop entered twice. */
  samePlace: z.array(z.object({ id: z.uuid(), name: z.string() })),
  invoices: z.array(z.object({ id: z.uuid(), code: z.string(), status: invoiceStatusSchema, date: z.iso.date() })),
  ...versionedSchema.shape,
});
export type CustomerDetail = z.infer<typeof customerDetailSchema>;

/** Exactly one way of saying where the point is. */
export const locationInputSchema = z.object({
  ...versionedSchema.shape,
  value: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('coordinates'), location: coordinatesSchema, source: z.enum(['phone', 'typed', 'qr']) }),
    /** `scanned` when the link was read from the code on an invoice. */
    z.object({ kind: z.literal('link'), link: z.string().trim().max(2_000), scanned: z.boolean().optional() }),
    /** Takes back a location given by mistake. */
    z.object({ kind: z.literal('previous') }),
    /** Answers to a link that disagrees with the saved location. */
    z.object({ kind: z.literal('keep-current') }),
    z.object({ kind: z.literal('use-link') }),
  ]),
});
export type LocationInput = z.infer<typeof locationInputSchema>;

export const MAX_PHOTO_BYTES = 200 * 1024;

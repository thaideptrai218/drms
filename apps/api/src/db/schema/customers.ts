import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './identity.ts';
import { imports } from './imports.ts';
import { organizations } from './organizations.ts';
import { regions } from './resources.ts';

/** What KiotViet said last. Only what differs from this is news; the rest may have been corrected here. */
export interface SeenCustomer {
  name: string;
  phone: string;
  address: string;
  regionText: string;
  /** Missing in what was seen before wards were kept. */
  ward?: string;
  note: string;
  mapsLink: string;
}

export interface PointBefore {
  /** The location in use then; null when there was none. */
  locationId: string | null;
  mapsLink: string | null;
  linkState: 'none' | 'waiting' | 'done' | 'failed' | 'conflict';
  linkLat: number | null;
  linkLng: number | null;
}

const time = () => timestamp({ withTimezone: true });
const orgId = () =>
  uuid()
    .notNull()
    .references(() => organizations.id);

export const customers = pgTable(
  'customers',
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: orgId(),
    /** Code in KiotViet; null for a customer added by hand. */
    code: text(),
    name: text().notNull(),
    phone: text().notNull(),
    /** House number, street, hamlet; older ones may also name the ward. */
    address: text().notNull(),
    ward: text().notNull().default(''),
    /** Province and former district, as KiotViet writes them. */
    regionText: text().notNull().default(''),
    /** Found from the two above. */
    regionId: uuid().references(() => regions.id),
    note: text().notNull(),
    /** `searchKey()` of the visible fields. */
    searchKey: text().notNull(),
    active: boolean().notNull().default(true),
    version: integer().notNull().default(1),
    seen: jsonb().$type<SeenCustomer>(),
    /** The import that created the record. */
    importId: uuid().references(() => imports.id),
    createdAt: time().notNull().defaultNow(),
    updatedAt: time()
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [unique('customers_code_unique').on(t.orgId, t.code), index().on(t.orgId, t.name), index().on(t.importId)],
);

/** An address to deliver to. Everyone has one of their own; invoices sent elsewhere add more. */
export const deliveryPoints = pgTable(
  'delivery_points',
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: orgId(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    /** Normalized address; empty for the customer's own, whose details live in `customers`. */
    key: text().notNull().default(''),
    name: text().notNull().default(''),
    phone: text().notNull().default(''),
    address: text().notNull().default(''),
    /** The newest Google Maps link known for this place; a scanned code is compared with it. */
    mapsLink: text(),
    linkState: text({ enum: ['none', 'waiting', 'done', 'failed', 'conflict'] })
      .notNull()
      .default('none'),
    /** Last time Google did not answer, so that the others go first. */
    linkTriedAt: time(),
    /** Where the link points, kept only while it disagrees with the current location. */
    linkLat: doublePrecision(),
    linkLng: doublePrecision(),
    /** How things were before somebody last set the location, to take it back. */
    beforeChange: jsonb().$type<PointBefore>(),
    version: integer().notNull().default(1),
  },
  (t) => [
    unique('delivery_points_key_unique').on(t.customerId, t.key),
    index().on(t.orgId, t.linkState),
    check('delivery_points_link_state_check', sql`${t.linkState} in ('none', 'waiting', 'done', 'failed', 'conflict')`),
    check('delivery_points_conflict_check', sql`(${t.linkState} = 'conflict') = (${t.linkLat} is not null and ${t.linkLng} is not null)`),
  ],
);

/** Coordinates are never overwritten: a new row replaces the current one and the old one stays. */
export const customerLocations = pgTable(
  'customer_locations',
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: orgId(),
    pointId: uuid()
      .notNull()
      .references(() => deliveryPoints.id, { onDelete: 'cascade' }),
    lat: doublePrecision().notNull(),
    lng: doublePrecision().notNull(),
    source: text({ enum: ['kiotviet', 'link', 'phone', 'typed', 'qr'] }).notNull(),
    createdBy: uuid().references(() => users.id),
    createdAt: time().notNull().defaultNow(),
    /** Null for the location in use. */
    replacedAt: time(),
  },
  (t) => [
    uniqueIndex('customer_locations_one_current').on(t.pointId).where(sql`${t.replacedAt} is null`),
    index().on(t.orgId, t.lat),
    check('customer_locations_range_check', sql`${t.lat} between -90 and 90 and ${t.lng} between -180 and 180`),
  ],
);

const bytea = customType<{ data: Uint8Array }>({ dataType: () => 'bytea' });

/** Apart from `customers` so that lists never load pictures. */
export const customerPhotos = pgTable('customer_photos', {
  customerId: uuid()
    .primaryKey()
    .references(() => customers.id, { onDelete: 'cascade' }),
  jpeg: bytea().notNull(),
  /** Copied from KiotViet, so undoing an import may drop it. A photo somebody took may not be lost. */
  imported: boolean().notNull().default(false),
  updatedBy: uuid()
    .notNull()
    .references(() => users.id),
  updatedAt: time().notNull().defaultNow(),
});

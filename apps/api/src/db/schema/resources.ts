import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { organizations } from './organizations.ts';

const common = () => ({
  id: uuid().primaryKey().defaultRandom(),
  orgId: uuid()
    .notNull()
    .references(() => organizations.id),
  active: boolean().notNull().default(true),
  version: integer().notNull().default(1),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const warehouses = pgTable(
  'warehouses',
  {
    ...common(),
    code: text().notNull(),
    name: text().notNull(),
    address: text().notNull(),
    lat: doublePrecision(),
    lng: doublePrecision(),
  },
  (t) => [
    unique('warehouses_code_unique').on(t.orgId, t.code),
    uniqueIndex('warehouses_one_active').on(t.orgId).where(sql`${t.active}`),
    check('warehouses_location_check', sql`(${t.lat} is null) = (${t.lng} is null)`),
    check('warehouses_range_check', sql`${t.lat} between -90 and 90 and ${t.lng} between -180 and 180`),
  ],
);

export const vehicles = pgTable(
  'vehicles',
  {
    ...common(),
    plate: text().notNull(),
    name: text().notNull(),
    energyType: text({ enum: ['diesel', 'petrol', 'electric'] }).notNull(),
    consumptionPer100Km: doublePrecision('consumption_per_100_km'),
    energyPriceVnd: doublePrecision(),
    payloadKg: doublePrecision(),
    weightKg: doublePrecision(),
    lengthM: doublePrecision(),
    widthM: doublePrecision(),
    heightM: doublePrecision(),
  },
  (t) => [
    unique('vehicles_plate_unique').on(t.orgId, t.plate),
    check('vehicles_energy_type_check', sql`${t.energyType} in ('diesel', 'petrol', 'electric')`),
  ],
);

export const regions = pgTable(
  'regions',
  {
    ...common(),
    name: text().notNull(),
    /** Monday is 1. */
    weekdays: integer()
      .array()
      .notNull()
      .default(sql`'{}'::integer[]`),
  },
  (t) => [index().on(t.orgId)],
);

/** Days that differ from the weekly rule of the regions. */
export const calendarDays = pgTable(
  'calendar_days',
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id),
    date: date({ mode: 'string' }).notNull(),
    /** Null is the whole warehouse. */
    regionId: uuid().references(() => regions.id),
    kind: text({ enum: ['off', 'extra'] }).notNull(),
    note: text().notNull(),
  },
  (t) => [
    unique('calendar_days_unique').on(t.orgId, t.date, t.regionId).nullsNotDistinct(),
    check('calendar_days_kind_check', sql`${t.kind} = 'off' or (${t.kind} = 'extra' and ${t.regionId} is not null)`),
  ],
);

/**
 * Every spelling of a region, its own name included, so that one constraint
 * guarantees a spelling never points at two regions.
 */
export const regionNames = pgTable(
  'region_names',
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id),
    regionId: uuid()
      .notNull()
      .references(() => regions.id, { onDelete: 'cascade' }),
    label: text().notNull(),
    /** `normalizeName(label)` */
    key: text().notNull(),
  },
  (t) => [unique('region_names_key_unique').on(t.orgId, t.key), index().on(t.regionId)],
);

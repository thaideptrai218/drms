import type { Coordinates } from '@drms/shared';
import { sql } from 'drizzle-orm';
import { boolean, check, integer, jsonb, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { users } from './identity.ts';
import { organizations } from './organizations.ts';
import { trips } from './trips.ts';

/** A stop as it was known when the order was decided. */
export interface StopSnapshot {
  pointId: string;
  customerId: string;
  name: string;
  phone: string;
  address: string;
  region: string;
  photo: string | null;
  location: Coordinates;
  /** Missing in versions from before trips could be driven. */
  note?: string;
  invoices: { id: string; code: string; note: string }[];
}

export interface TripSnapshot {
  depot: { name: string; location: Coordinates };
  /** In the order they are driven. */
  stops: StopSnapshot[];
  /** See `placed` of a driver's trip. */
  placed?: string[];
}

/** Every order somebody decided on. Rows are never changed; a new decision adds one. */
export const tripVersions = pgTable(
  'trip_versions',
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id),
    tripId: uuid()
      .notNull()
      .references(() => trips.id),
    no: integer().notNull(),
    /** `manual` when nobody asked Google about this order. */
    source: text({ enum: ['google', 'manual'] }).notNull(),
    snapshot: jsonb().$type<TripSnapshot>().notNull(),
    createdBy: uuid()
      .notNull()
      .references(() => users.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('trip_versions_no_unique').on(t.tripId, t.no), check('trip_versions_source_check', sql`${t.source} in ('google', 'manual')`)],
);

/** Requests sent to Google, by month of its own calendar, for all organizations: they share one free allowance. */
export const routingUsage = pgTable('routing_usage', {
  /** Like 2027-01. */
  month: text().primaryKey(),
  requests: integer().notNull().default(0),
});

/** One row for everybody, like the allowance itself. Missing until somebody changes the cap. */
export const routingSettings = pgTable(
  'routing_settings',
  { id: boolean().primaryKey().default(true), monthlyCap: integer().notNull() },
  (t) => [check('routing_settings_one_row', sql`${t.id}`)],
);

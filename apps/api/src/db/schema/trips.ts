import { sql } from 'drizzle-orm';
import { boolean, check, date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './identity.ts';
import { invoices } from './invoices.ts';
import { organizations } from './organizations.ts';
import { vehicles } from './resources.ts';

export const trips = pgTable(
  'trips',
  {
    /** Chosen by the phone, so that sending the form twice makes one trip. */
    id: uuid().primaryKey(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id),
    name: text().notNull(),
    /** Day of delivery in Vietnam. */
    date: date({ mode: 'string' }).notNull(),
    /** Where the trip is meant to go; only helps to name it and to choose invoices. */
    regionIds: uuid()
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    assigneeId: uuid()
      .notNull()
      .references(() => users.id),
    vehicleId: uuid().references(() => vehicles.id),
    status: text({ enum: ['draft', 'ready', 'running', 'done', 'cancelled'] })
      .notNull()
      .default('draft'),
    version: integer().notNull().default(1),
    createdBy: uuid()
      .notNull()
      .references(() => users.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index().on(t.orgId, t.status, t.date),
    index().on(t.assigneeId),
    check('trips_status_check', sql`${t.status} in ('draft', 'ready', 'running', 'done', 'cancelled')`),
  ],
);

/** Which trip has which invoice. A row stays after the invoice left, as history. */
export const tripInvoices = pgTable(
  'trip_invoices',
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id),
    tripId: uuid()
      .notNull()
      .references(() => trips.id),
    invoiceId: uuid()
      .notNull()
      .references(() => invoices.id),
    addedBy: uuid()
      .notNull()
      .references(() => users.id),
    addedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Null while the invoice is in the trip. */
    removedAt: timestamp({ withTimezone: true }),
    removedBy: uuid().references(() => users.id),
    /** The trip it went to, when it was moved. */
    movedTo: uuid().references(() => trips.id),
    /** Somebody else took it out and the holder has not been told yet. */
    unseen: boolean().notNull().default(false),
  },
  (t) => [
    // The last word on two people taking the same paper at once.
    uniqueIndex('trip_invoices_one_active').on(t.invoiceId).where(sql`${t.removedAt} is null`),
    index().on(t.tripId),
  ],
);

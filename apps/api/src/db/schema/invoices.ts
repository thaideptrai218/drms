import { sql } from 'drizzle-orm';
import { type AnyPgColumn, boolean, check, date, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { customers, deliveryPoints } from './customers.ts';
import { imports } from './imports.ts';
import { organizations } from './organizations.ts';

/** What KiotViet said last; see SeenCustomer. */
export interface SeenInvoice {
  customerCode: string;
  /** Key of the delivery point; null when the file never said where. */
  pointKey: string | null;
  note: string;
  date: string;
}

/** What has to be delivered. Holds no money and no goods on purpose. */
export const invoices = pgTable(
  'invoices',
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id),
    code: text().notNull(),
    customerId: uuid()
      .notNull()
      .references(() => customers.id),
    pointId: uuid()
      .notNull()
      .references(() => deliveryPoints.id),
    status: text({ enum: ['waiting', 'in_trip', 'delivered', 'cancelled', 'not_needed'] })
      .notNull()
      .default('waiting'),
    /** Why it was cancelled or will not be delivered. */
    reason: text(),
    /** Date of sale in Vietnam. The day of delivery belongs to the trip. */
    date: date({ mode: 'string' }).notNull(),
    note: text().notNull(),
    /** The day a customer asked for instead. */
    deliverOn: date({ mode: 'string' }),
    /** Results contradict each other, or came too late to count by themselves. */
    needsReview: boolean().notNull().default(false),
    source: text({ enum: ['kiotviet', 'manual'] }).notNull(),
    seen: jsonb().$type<SeenInvoice>(),
    /** The import that created the record. */
    importId: uuid().references(() => imports.id),
    /** The corrected invoice that took the place of this one. */
    replacedBy: uuid().references((): AnyPgColumn => invoices.id, { onDelete: 'set null' }),
    version: integer().notNull().default(1),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('invoices_code_unique').on(t.orgId, t.code),
    index().on(t.orgId, t.status, t.date),
    index().on(t.customerId),
    index().on(t.importId),
    index().on(t.pointId),
    check('invoices_status_check', sql`${t.status} in ('waiting', 'in_trip', 'delivered', 'cancelled', 'not_needed')`),
  ],
);

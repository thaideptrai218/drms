import { FAIL_REASONS, OUTCOMES } from '@drms/shared';
import { sql } from 'drizzle-orm';
import { bigserial, boolean, check, date, doublePrecision, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './identity.ts';
import { invoices } from './invoices.ts';
import { organizations } from './organizations.ts';
import { trips } from './trips.ts';

const time = () => timestamp({ withTimezone: true });

/** Everything anybody reported about a delivery. Rows are only ever added; the last `applied` one of an invoice in a trip counts. */
export const deliveryEvents = pgTable(
  'delivery_events',
  {
    /** Chosen by the phone. */
    id: uuid().primaryKey(),
    /** Order of arrival; clocks are no help with that. */
    seq: bigserial({ mode: 'number' }).notNull(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id),
    tripId: uuid()
      .notNull()
      .references(() => trips.id),
    invoiceId: uuid()
      .notNull()
      .references(() => invoices.id),
    actorId: uuid()
      .notNull()
      .references(() => users.id),
    outcome: text({ enum: OUTCOMES }).notNull(),
    reason: text({ enum: FAIL_REASONS }),
    date: date({ mode: 'string' }),
    /** The trip it was postponed to. Not a reference either. */
    moveTo: uuid(),
    /** Not a reference: a phone may name an event that never arrived, and must still be heard. */
    replaces: uuid(),
    /** What the server made of it; see `RecordedVerdict`. */
    verdict: text({ enum: ['applied', 'same', 'conflict', 'late'] }).notNull(),
    /** Entered by an admin, with the reason in `why`. */
    office: boolean().notNull().default(false),
    why: text(),
    lat: doublePrecision(),
    lng: doublePrecision(),
    accuracyM: doublePrecision(),
    gpsProblem: text({ enum: ['denied', 'unavailable'] }),
    /** Clock of the phone. */
    deviceAt: time().notNull(),
    receivedAt: time().notNull().defaultNow(),
  },
  (t) => [
    index().on(t.tripId, t.seq),
    index().on(t.invoiceId, t.seq),
    check('delivery_events_office_check', sql`${t.office} = (${t.why} is not null)`),
  ],
);

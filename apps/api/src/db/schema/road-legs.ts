import { doublePrecision, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Drives the road service was asked for, so that each is paid for once whoever looks at it. Two
 * places and nothing about who lives there or who drove. Only the routing code reads it.
 */
export const roadLegs = pgTable(
  'road_legs',
  {
    /** `lat,lng` */
    fromPlace: text().notNull(),
    toPlace: text().notNull(),
    km: doublePrecision().notNull(),
    minutes: doublePrecision().notNull(),
    line: text().notNull(),
    foundAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.fromPlace, t.toPlace] })],
);

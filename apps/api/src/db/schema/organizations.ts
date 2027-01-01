import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Every business table points here through org_id. */
export const organizations = pgTable('organizations', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

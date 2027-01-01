import type { ImportItem, ImportOutcome } from '@drms/shared';
import { index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './identity.ts';
import { organizations } from './organizations.ts';

export const imports = pgTable(
  'imports',
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id),
    kind: text({ enum: ['customers', 'invoices'] }).notNull(),
    fileName: text().notNull(),
    counts: jsonb().$type<Partial<Record<ImportOutcome, number>>>().notNull(),
    newCustomers: integer().notNull(),
    /** What happened to each line. Unchanged lines are only counted. */
    items: jsonb().$type<ImportItem[]>().notNull(),
    createdBy: uuid()
      .notNull()
      .references(() => users.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    undoneAt: timestamp({ withTimezone: true }),
  },
  (t) => [index().on(t.orgId, t.createdAt)],
);

import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import pg from 'pg';
import { setUpAppRole } from './app-role.ts';
import * as schema from './schema/index.ts';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DbHandle {
  db: Db;
  migrate: () => Promise<void>;
  close: () => Promise<void>;
}

const options = { schema, casing: 'snake_case' } as const;
const LOCAL_DATA_DIR = '.data/pglite';

export function connectPostgres(url: string, onError: (error: Error) => void): DbHandle {
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    // Neon needs a moment to wake up; idle clients are released so it can sleep again.
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 30_000,
  });
  // Without a listener, Neon closing an idle connection would crash the process.
  pool.on('error', onError);
  const db = drizzlePg(pool, options);
  return { db, migrate: () => migratePg(db, { migrationsFolder: 'drizzle' }).then(() => setUpAppRole(db)), close: () => pool.end() };
}

/** In-process PostgreSQL for development and tests. Without `dataDir` it lives in memory. */
export function connectLocal(dataDir?: string): DbHandle {
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzlePglite(client, options);
  return { db, migrate: () => migratePglite(db, { migrationsFolder: 'drizzle' }).then(() => setUpAppRole(db)), close: () => client.close() };
}

export function connectDb(url: string | undefined, onError: (error: Error) => void): DbHandle {
  return url ? connectPostgres(url, onError) : connectLocal(LOCAL_DATA_DIR);
}

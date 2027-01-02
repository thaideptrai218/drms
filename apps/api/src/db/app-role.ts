import { sql } from 'drizzle-orm';
import type { Db } from './client.ts';

/** Owns nothing and cannot sign in: `withActor` becomes this role, so that row level security applies. */
export const APP_ROLE = 'drms_app';

/** Written once and never changed. Other roles may add rows, and the database refuses the rest. */
const HISTORY = 'delivery_events, trip_versions, audit_logs';

/**
 * Gives the role what it needs. Runs after every migration and not inside one: a role belongs to the
 * server and not to the database, so a restored backup or a new branch would lack it.
 */
export async function setUpAppRole(db: Db) {
  const statements = [
    `do $$ begin if not exists (select from pg_roles where rolname = '${APP_ROLE}') then create role ${APP_ROLE} nologin; end if; end $$`,
    // Whoever creates a role may still not act as it without this.
    `grant ${APP_ROLE} to current_user with inherit false, set true`,
    `grant usage on schema public to ${APP_ROLE}`,
    `grant select, insert, update, delete on all tables in schema public to ${APP_ROLE}`,
    `revoke update, delete on ${HISTORY} from ${APP_ROLE}`,
    `revoke insert, update, delete on routing_usage from ${APP_ROLE}`,
    `revoke all on road_legs from ${APP_ROLE}`,
    `revoke all on verifications from ${APP_ROLE}`,
    `grant usage on all sequences in schema public to ${APP_ROLE}`,
  ];
  await db.transaction(async (tx) => {
    for (const statement of statements) await tx.execute(sql.raw(statement));
  });
}

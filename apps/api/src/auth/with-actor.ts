import type { Role } from '@drms/shared';
import { sql } from 'drizzle-orm';
import { APP_ROLE } from '../db/app-role.ts';
import type { Db } from '../db/client.ts';

export interface Actor {
  id: string;
  orgId: string;
  role: Role;
  name: string;
  username: string;
}

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * The only way business code reaches the database: one transaction on behalf of one person. It gives
 * up the rights of the owner first, so that row level security holds even where a query forgot to ask.
 */
export const withActor = <T>(db: Db, { id, orgId, role }: Actor, run: (tx: Tx) => Promise<T>): Promise<T> =>
  db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.user_id', ${id}, true), set_config('app.org_id', ${orgId}, true), set_config('app.role', ${role}, true), set_config('role', ${APP_ROLE}, true)`,
    );
    return run(tx);
  });

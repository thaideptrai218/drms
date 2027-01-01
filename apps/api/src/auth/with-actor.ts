import type { Role } from '@drms/shared';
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
 * The only way business code reaches the database: one transaction on behalf of one person.
 * Row level security will read the actor from here, so queries must not go around it.
 */
export const withActor = <T>(db: Db, _actor: Actor, run: (tx: Tx) => Promise<T>): Promise<T> => db.transaction(run);

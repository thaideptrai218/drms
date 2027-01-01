import { connectLocal } from '../src/db/client.ts';

/** A migrated, empty, in-memory database. Close it after use. */
export async function createTestDb() {
  const handle = connectLocal();
  await handle.migrate();
  return handle;
}

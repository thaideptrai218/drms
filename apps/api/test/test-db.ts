import { connectLocal } from '../src/db/client.ts';

/** A migrated, empty, in-memory database. Close it after use. */
export async function createTestDb() {
  const handle = connectLocal();
  await handle.migrate();
  return handle;
}

export const TEST_ORIGIN = 'https://drms.test';
export const TEST_AUTH = { secret: 'test-secret-test-secret-test-secret-0', webOrigins: [TEST_ORIGIN] };

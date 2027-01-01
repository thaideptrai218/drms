import { eq } from 'drizzle-orm';
import type { Tx } from '../auth/with-actor.ts';
import { ApiError } from '../http/api-error.ts';
import { organizations } from './schema/index.ts';

/**
 * Makes changes that span several rows of an organization take turns. "No key update" rather than
 * "update": audit rows refer to the organization, and a full lock would deadlock with them.
 */
export const takeTurns = (tx: Tx, orgId: string) =>
  tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, orgId)).for('no key update');

/** Call with the row already locked. Returns the version to store. */
export function nextVersion(current: { version: number }, sent: number | undefined) {
  if (current.version !== sent) {
    throw new ApiError('VERSION_CONFLICT', 'Có người vừa sửa mục này. Quay lại danh sách, mở lại rồi sửa tiếp.');
  }
  return current.version + 1;
}

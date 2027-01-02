import type { Actor, Tx } from '../auth/with-actor.ts';
import { auditLogs } from './schema/index.ts';

interface AuditEntry {
  action: 'create' | 'update' | 'lock' | 'unlock' | 'change-role' | 'reset-password' | 'change-password' | 'set-location' | 'set-photo' | 'remove-photo' | 'archive' | 'restore' | 'change-status' | 'import' | 'undo-import' | 'add-invoices' | 'remove-invoices' | 'save-route' | 'cancel' | 'start' | 'complete' | 'office-result' | 'remove' | 'set-routing-cap';
  entityType: 'user' | 'warehouse' | 'vehicle' | 'region' | 'customer' | 'invoice' | 'import' | 'trip' | 'calendar-day' | 'organization';
  entityId: string;
  /** Field names and harmless values only; see the table comment. */
  detail?: Record<string, unknown>;
}

export const writeAudit = (tx: Tx, actor: Pick<Actor, 'orgId'> & { id: string | null }, entry: AuditEntry) =>
  tx.insert(auditLogs).values({ ...entry, orgId: actor.orgId, actorId: actor.id });

/** Names of the fields that differ, for `detail.fields`. */
export const changedFields = (before: Record<string, unknown>, after: Record<string, unknown>) =>
  Object.keys(after).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));

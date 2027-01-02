import { type Warehouse, warehouseInputSchema, warehouseSchema } from '@drms/shared';
import { asc, desc, eq } from 'drizzle-orm';
import { STAFF } from '../auth/access-control.ts';
import type { Db } from '../db/client.ts';
import { nextVersion, takeTurns } from '../db/save-guard.ts';
import { warehouses } from '../db/schema/index.ts';
import { explainDuplicates } from '../db/unique-violation.ts';
import { changedFields, writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import { outdateRoutes } from '../trips/trip-route.ts';
import { masterDataRoutes } from './master-data-routes.ts';

const toWarehouse = ({ id, code, name, address, active, version, lat, lng }: typeof warehouses.$inferSelect): Warehouse => ({
  id,
  code,
  name,
  address,
  active,
  version,
  location: lat === null || lng === null ? null : { lat, lng },
});

export const warehouseRoutes = (db: Db) =>
  masterDataRoutes(db, {
    path: '/warehouses',
    input: warehouseInputSchema,
    output: warehouseSchema,
    readers: STAFF,
    list: async (tx, actor) => {
      const rows = await tx
        .select()
        .from(warehouses)
        .where(eq(warehouses.orgId, actor.orgId))
        .orderBy(desc(warehouses.active), asc(warehouses.name));
      return rows.map(toWarehouse);
    },
    save: async (tx, actor, target, { location, ...input }) => {
      // Two people switching warehouses at once take turns instead of hitting the one-active rule.
      await takeTurns(tx, actor.orgId);
      const mine = eq(warehouses.orgId, actor.orgId);
      const all = await tx.select().from(warehouses).where(mine);
      const before = all.find((row) => row.id === target?.id);
      if (target && !before) throw new ApiError('NOT_FOUND', 'Không tìm thấy kho này.');
      const version = before ? nextVersion(before, target?.version) : 1;

      const others = all.filter((row) => row.active && row.id !== target?.id);
      if (!input.active && !others.length) {
        throw new ApiError('INVALID_TRANSITION', 'Phải có một kho đang dùng. Muốn đổi kho thì mở kho kia rồi chọn "Đang dùng".');
      }
      if (input.active) {
        for (const { id: entityId, version: old } of others) {
          await tx.update(warehouses).set({ active: false, version: old + 1 }).where(eq(warehouses.id, entityId));
          await writeAudit(tx, actor, { action: 'update', entityType: 'warehouse', entityId, detail: { fields: ['active'] } });
        }
      }
      const values = { ...input, lat: location?.lat ?? null, lng: location?.lng ?? null };
      const stored = { ...values, version };
      const [row] = await explainDuplicates({ warehouses_code_unique: 'Mã kho này đã có. Chọn mã khác.' }, () =>
        before
          ? tx.update(warehouses).set(stored).where(eq(warehouses.id, before.id)).returning()
          : tx.insert(warehouses).values({ ...stored, orgId: actor.orgId }).returning(),
      );
      const old = all.find((each) => each.active);
      if (row!.active && (old?.lat !== row!.lat || old?.lng !== row!.lng)) await outdateRoutes(tx, actor.orgId);
      await writeAudit(tx, actor, {
        action: before ? 'update' : 'create',
        entityType: 'warehouse',
        entityId: row!.id,
        detail: before && { fields: changedFields(before, values) },
      });
      return toWarehouse(row!);
    },
  });

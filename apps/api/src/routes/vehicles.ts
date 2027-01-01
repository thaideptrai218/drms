import { vehicleInputSchema, vehicleSchema } from '@drms/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import { STAFF } from '../auth/access-control.ts';
import type { Db } from '../db/client.ts';
import { nextVersion } from '../db/save-guard.ts';
import { vehicles } from '../db/schema/index.ts';
import { explainDuplicates } from '../db/unique-violation.ts';
import { changedFields, writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import { masterDataRoutes } from './master-data-routes.ts';

export const vehicleRoutes = (db: Db) =>
  masterDataRoutes(db, {
    path: '/vehicles',
    input: vehicleInputSchema,
    output: vehicleSchema,
    readers: STAFF,
    list: (tx, actor) =>
      tx.select().from(vehicles).where(eq(vehicles.orgId, actor.orgId)).orderBy(desc(vehicles.active), asc(vehicles.name)),
    save: async (tx, actor, target, input) => {
      const mine = eq(vehicles.orgId, actor.orgId);
      const [before] = target
        ? await tx.select().from(vehicles).where(and(mine, eq(vehicles.id, target.id))).for('no key update')
        : [];
      if (target && !before) throw new ApiError('NOT_FOUND', 'Không tìm thấy xe này.');
      const version = before ? nextVersion(before, target?.version) : 1;
      const [row] = await explainDuplicates({ vehicles_plate_unique: 'Biển số này đã có. Kiểm tra lại.' }, () =>
        before
          ? tx.update(vehicles).set({ ...input, version }).where(eq(vehicles.id, before.id)).returning()
          : tx.insert(vehicles).values({ ...input, orgId: actor.orgId }).returning(),
      );
      await writeAudit(tx, actor, {
        action: before ? 'update' : 'create',
        entityType: 'vehicle',
        entityId: row!.id,
        detail: before && { fields: changedFields(before, input) },
      });
      return row!;
    },
  });

import { normalizeName, type Region, regionInputSchema, regionSchema } from '@drms/shared';
import { asc, desc, eq } from 'drizzle-orm';
import { EVERYONE } from '../auth/access-control.ts';
import { assignMissingRegions } from '../customers/find-region.ts';
import type { Db } from '../db/client.ts';
import { nextVersion, takeTurns } from '../db/save-guard.ts';
import { regionNames, regions } from '../db/schema/index.ts';
import { explainDuplicates } from '../db/unique-violation.ts';
import { changedFields, writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { masterDataRoutes } from './master-data-routes.ts';

async function listRegions(tx: Tx, actor: Actor): Promise<Region[]> {
  const rows = await tx
    .select()
    .from(regions)
    .where(eq(regions.orgId, actor.orgId))
    .orderBy(desc(regions.active), asc(regions.name));
  const names = await tx.select().from(regionNames).where(eq(regionNames.orgId, actor.orgId)).orderBy(asc(regionNames.label));
  return rows.map(({ id, name, weekdays, active, version }) => ({
    id,
    name,
    weekdays,
    active,
    version,
    aliases: names.filter((n) => n.regionId === id && n.key !== normalizeName(name)).map((n) => n.label),
  }));
}

export const regionRoutes = (db: Db) =>
  masterDataRoutes(db, {
    path: '/regions',
    input: regionInputSchema,
    output: regionSchema,
    readers: EVERYONE,
    list: listRegions,
    save: async (tx, actor, target, { aliases, weekdays, ...fields }) => {
      const input = { ...fields, weekdays: [...new Set(weekdays)].sort() };
      // Regions may trade names with each other, so they are saved one at a time.
      await takeTurns(tx, actor.orgId);
      const before = (await listRegions(tx, actor)).find((region) => region.id === target?.id);
      if (target && !before) throw new ApiError('NOT_FOUND', 'Không tìm thấy khu vực này.');
      const version = before ? nextVersion(before, target?.version) : 1;

      const [row] = before
        ? await tx.update(regions).set({ ...input, version }).where(eq(regions.id, before.id)).returning()
        : await tx.insert(regions).values({ ...input, orgId: actor.orgId }).returning();
      const regionId = row!.id;

      // First spelling wins, so the region's own name is kept over an equal alias.
      const labels = new Map<string, string>();
      for (const label of [input.name, ...aliases]) {
        const key = normalizeName(label);
        if (key && !labels.has(key)) labels.set(key, label);
      }
      await tx.delete(regionNames).where(eq(regionNames.regionId, regionId));
      await explainDuplicates({ region_names_key_unique: 'Có tên đã dùng cho khu vực khác. Kiểm tra lại các tên gọi.' }, () =>
        tx.insert(regionNames).values([...labels].map(([key, label]) => ({ key, label, regionId, orgId: actor.orgId }))),
      );

      await assignMissingRegions(tx, actor.orgId);

      const saved = (await listRegions(tx, actor)).find((region) => region.id === regionId)!;
      await writeAudit(tx, actor, {
        action: before ? 'update' : 'create',
        entityType: 'region',
        entityId: regionId,
        detail: before && { fields: changedFields(before, { name: saved.name, weekdays: saved.weekdays, active: saved.active, aliases: saved.aliases }) },
      });
      return saved;
    },
  });

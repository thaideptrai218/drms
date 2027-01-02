import { normalizeName } from '@drms/shared';
import { eq } from 'drizzle-orm';
import type { Tx } from '../auth/with-actor.ts';
import { takeTurns } from '../db/save-guard.ts';
import { regionNames, regions } from '../db/schema/index.ts';
import { regionNameOf } from '../places/vietnam-places.ts';

export interface Place {
  area: string;
  ward: string;
}

/** Tells the region of each of these places. A region nobody has met before is added, so none has to be made by hand. */
export async function findRegions(tx: Tx, orgId: string, places: readonly Place[]): Promise<(place: Place) => string | null> {
  const wanted = new Map(places.map(regionNameOf).filter(Boolean).map((name) => [normalizeName(name), name]));
  const load = async () => {
    const names = await tx.select().from(regionNames).where(eq(regionNames.orgId, orgId));
    return new Map(names.map(({ key, regionId }) => [key, regionId]));
  };
  let known = await load();
  if ([...wanted.keys()].some((key) => !known.has(key))) {
    // Two people may bring the same new region at once.
    await takeTurns(tx, orgId);
    known = await load();
    const missing = [...wanted].filter(([key]) => !known.has(key));
    if (missing.length) {
      const added = missing.map(([key, name]) => ({ id: crypto.randomUUID(), key, name }));
      await tx.insert(regions).values(added.map(({ id, name }) => ({ id, name, orgId })));
      await tx.insert(regionNames).values(added.map(({ id, key, name }) => ({ regionId: id, key, label: name, orgId })));
      for (const { id, key } of added) known.set(key, id);
    }
  }
  return (place) => known.get(normalizeName(regionNameOf(place))) ?? null;
}

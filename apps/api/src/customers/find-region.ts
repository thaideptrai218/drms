import { normalizeName } from '@drms/shared';
import { and, eq, isNull, ne } from 'drizzle-orm';
import type { Tx } from '../auth/with-actor.ts';
import { customers, regionNames } from '../db/schema/index.ts';

const UNIT = /^(?:thanh pho|thi xa|thi tran|huyen|quan|phuong|xa|tinh|tp\.?) /;

/** Finds the region for KiotViet's "Hòa Bình - Huyện Tân Lạc": the whole text first, then the district. */
export async function regionFinder(tx: Tx, orgId: string) {
  const names = await tx.select().from(regionNames).where(eq(regionNames.orgId, orgId));
  const byKey = new Map(names.map(({ key, regionId }) => [key, regionId]));
  return (text: string): string | null => {
    const district = normalizeName(text.split(/\s[-–]\s/).at(-1) ?? '');
    for (const key of [normalizeName(text), district, district.replace(UNIT, '')]) {
      const found = byKey.get(key);
      if (found) return found;
    }
    return null;
  };
}

/** Gives a region to customers whose KiotViet spelling has just been taught. */
export async function assignMissingRegions(tx: Tx, orgId: string) {
  const missing = and(eq(customers.orgId, orgId), isNull(customers.regionId), ne(customers.regionText, ''));
  const texts = await tx.selectDistinct({ text: customers.regionText }).from(customers).where(missing);
  const find = await regionFinder(tx, orgId);
  for (const { text } of texts) {
    const regionId = find(text);
    if (regionId) await tx.update(customers).set({ regionId }).where(and(missing, eq(customers.regionText, text)));
  }
}

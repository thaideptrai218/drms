import type { Coordinates, RouteLeg } from '@drms/shared';
import { and, inArray, lt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { roadLegs } from '../db/schema/index.ts';
import type { RoutingProvider } from './routing-provider.ts';

/** Roads change slowly, but they do change. */
const KEEP_DAYS = 90;

const placeOf = ({ lat, lng }: Coordinates) => `${lat},${lng}`;
const keyOf = (from: string, to: string) => `${from} ${to}`;

/** Asks the road service only for the drives nobody asked for before. */
export function withKnownRoads(db: Db, provider: RoutingProvider): RoutingProvider {
  const oldest = () => new Date(Date.now() - KEEP_DAYS * 86_400_000);

  async function known(places: readonly string[]) {
    const rows = await db
      .select()
      .from(roadLegs)
      .where(and(inArray(roadLegs.fromPlace, places.slice(0, -1)), inArray(roadLegs.toPlace, places.slice(1)), sql`${roadLegs.foundAt} >= ${oldest().toISOString()}`));
    return new Map(rows.map(({ fromPlace, toPlace, km, minutes, line }) => [keyOf(fromPlace, toPlace), { km, minutes, line }]));
  }

  async function keep(path: readonly Coordinates[], legs: readonly RouteLeg[]) {
    const places = path.map(placeOf);
    // One statement may not touch the same drive twice.
    const rows = new Map(legs.map((leg, i) => [keyOf(places[i]!, places[i + 1]!), { fromPlace: places[i]!, toPlace: places[i + 1]!, ...leg, foundAt: new Date() }]));
    if (!rows.size) return;
    await db
      .insert(roadLegs)
      .values([...rows.values()])
      .onConflictDoUpdate({
        target: [roadLegs.fromPlace, roadLegs.toPlace],
        set: { km: sql`excluded.km`, minutes: sql`excluded.minutes`, line: sql`excluded.line`, foundAt: sql`excluded.found_at` },
      });
    await db.delete(roadLegs).where(lt(roadLegs.foundAt, oldest()));
  }

  return {
    maxPoints: provider.maxPoints,
    async order(start, points, end) {
      const answer = await provider.order(start, points, end);
      await keep([start, ...answer.sequence.map((i) => points[i]!), end], answer.legs);
      return answer;
    },
    async measure(path) {
      const places = path.map(placeOf);
      const roads = await known(places);
      const legs = places.slice(1).map((to, i) => roads.get(keyOf(places[i]!, to)));
      const first = legs.indexOf(undefined);
      if (first < 0) return legs as RouteLeg[];
      // One question for the shortest piece that holds every missing drive.
      const last = legs.lastIndexOf(undefined);
      const piece = path.slice(first, last + 2);
      const found = await provider.measure(piece);
      await keep(piece, found);
      return [...legs.slice(0, first), ...found, ...legs.slice(last + 1)] as RouteLeg[];
    },
  };
}

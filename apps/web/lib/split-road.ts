import type { Coordinates } from '@drms/shared';
import { distanceM } from '@drms/shared';

/** Further from the road than this, the driver is on another one, and nothing of this one counts as driven. */
const ON_ROAD_M = 120;

/** Cuts a road where the driver is, so that what lies behind can be drawn faintly. */
export function splitRoad(road: Coordinates[], here: Coordinates | null): { driven: Coordinates[]; ahead: Coordinates[] } {
  const whole = { driven: [], ahead: road };
  if (!here) return whole;
  const narrow = Math.cos((here.lat * Math.PI) / 180);
  let best = { away: Infinity, leg: 0, place: here };
  for (let leg = 0; leg < road.length - 1; leg += 1) {
    const [from, to] = [road[leg]!, road[leg + 1]!];
    const [x, y] = [(to.lng - from.lng) * narrow, to.lat - from.lat];
    const long = x * x + y * y;
    const along = long ? Math.min(1, Math.max(0, ((here.lng - from.lng) * narrow * x + (here.lat - from.lat) * y) / long)) : 0;
    const place = { lat: from.lat + (to.lat - from.lat) * along, lng: from.lng + (to.lng - from.lng) * along };
    const away = distanceM(here, place);
    if (away < best.away) best = { away, leg, place };
  }
  if (best.away > ON_ROAD_M) return whole;
  return { driven: [...road.slice(0, best.leg + 1), best.place], ahead: [best.place, ...road.slice(best.leg + 1)] };
}

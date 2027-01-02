import { z } from 'zod';

export const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type Coordinates = z.infer<typeof coordinatesSchema>;

/** Rough box around mainland Vietnam and its islands; used for warnings, never to reject. */
const inVietnam = ({ lat, lng }: Coordinates) => lat >= 8 && lat <= 23.5 && lng >= 102 && lng <= 115;

const DEGREES = String.raw`(\d{1,3})°\s*(\d{1,2})['′’]\s*(\d{1,2}(?:\.\d+)?)["″”]\s*`;
const DEGREE_PAIR = String.raw`${DEGREES}([NS])[\s,;]*${DEGREES}([EW])`;

/** Reads 20°49'28.6"N 105°21'06.4"E, the name Google gives to a dropped pin. */
function parseDegrees(text: string): Coordinates | null {
  const match = new RegExp(`^\\s*${DEGREE_PAIR}\\s*$`).exec(text);
  if (!match) return null;
  const value = (at: number, negative: string) =>
    (Number(match[at]) + Number(match[at + 1]) / 60 + Number(match[at + 2]) / 3600) * (match[at + 3] === negative ? -1 : 1);
  return coordinatesSchema.safeParse({ lat: value(1, 'S'), lng: value(5, 'W') }).data ?? null;
}

/** Reads the two forms Google Maps copies: "20.8245, 105.3391" and 20°49'28.6"N 105°21'06.4"E. Returns null for anything else. */
export function parseCoordinates(text: string): Coordinates | null {
  const degrees = parseDegrees(text);
  if (degrees) return degrees;
  const match = /^\s*\(?\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*\)?\s*$/.exec(text);
  if (!match) return null;
  const result = coordinatesSchema.safeParse({ lat: Number(match[1]), lng: Number(match[2]) });
  // A swapped pair such as "105.3, 20.8" has an impossible latitude; keep it so the user can be asked.
  if (!result.success) {
    const swapped = coordinatesSchema.safeParse({ lat: Number(match[2]), lng: Number(match[1]) });
    return swapped.success ? { lat: Number(match[1]), lng: Number(match[2]) } : null;
  }
  return result.data;
}

export const formatCoordinates = ({ lat, lng }: Coordinates) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

/** Addresses are in here only to be passed over: numbers inside them are not what somebody wrote down. */
const AMONG_WORDS = new RegExp(String.raw`https?:\/\/\S+|${DEGREE_PAIR}|(?<![\d.,-])\d{1,2}\.\d{4,}\s*[,;\s]\s*\d{3}\.\d{4,}(?!\d|\.\d)`, 'gi');

/**
 * Takes the first place out of a free text such as "Cổng sau 20.8245, 105.3391". Among words a pair must
 * lie in Vietnam and have four decimals, so that prices and phone numbers are left alone.
 */
export function splitCoordinates(text: string): { location: Coordinates | null; text: string } {
  const whole = parseCoordinates(text);
  if (whole && checkCoordinates(whole) === 'ok') return { location: whole, text: '' };
  let location: Coordinates | null = null;
  const rest = text.replace(AMONG_WORDS, (found) => {
    const place = location ? null : parseCoordinates(found);
    if (!place || checkCoordinates(place) !== 'ok') return found;
    location = place;
    return ' ';
  });
  return { location, text: location ? rest.replace(/[ \t]+/g, ' ').trim() : text };
}

/** What looks wrong with a pair. The caller warns and offers a fix; it never changes the value by itself. */
export function checkCoordinates(value: Coordinates): 'ok' | 'swapped' | 'outside-vietnam' {
  if (inVietnam(value)) return 'ok';
  return inVietnam({ lat: value.lng, lng: value.lat }) ? 'swapped' : 'outside-vietnam';
}

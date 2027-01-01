import { z } from 'zod';

export const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type Coordinates = z.infer<typeof coordinatesSchema>;

/** Rough box around mainland Vietnam and its islands; used for warnings, never to reject. */
const inVietnam = ({ lat, lng }: Coordinates) => lat >= 8 && lat <= 23.5 && lng >= 102 && lng <= 115;

/** Reads "20.8245, 105.3391", the form Google Maps copies. Returns null for anything else. */
export function parseCoordinates(text: string): Coordinates | null {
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

/** What looks wrong with a pair. The caller warns and offers a fix; it never changes the value by itself. */
export function checkCoordinates(value: Coordinates): 'ok' | 'swapped' | 'outside-vietnam' {
  if (inVietnam(value)) return 'ok';
  return inVietnam({ lat: value.lng, lng: value.lat }) ? 'swapped' : 'outside-vietnam';
}

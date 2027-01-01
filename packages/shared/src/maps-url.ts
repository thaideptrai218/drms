import { type Coordinates, coordinatesSchema, parseCoordinates } from './coordinates.ts';

export type MapsUrl =
  | { kind: 'coordinates'; location: Coordinates }
  /** Has to be opened by the server to see where it points. */
  | { kind: 'short' }
  /** A Google Maps link that names a shop or a view of the map, not a delivery point. */
  | { kind: 'unclear' }
  | { kind: 'not-maps' };

const GOOGLE_MAPS_HOST = /^(?:www\.|maps\.)?google\.(?:com|com\.vn|vn)$/;

const isShort = (url: URL) =>
  url.hostname === 'maps.app.goo.gl' || (url.hostname === 'goo.gl' && url.pathname.startsWith('/maps/'));

/** Hosts the server may contact while opening a link. Checked again after every redirect. */
export const isMapsUrl = (url: URL) =>
  url.protocol === 'https:' &&
  !url.port &&
  !url.username &&
  (isShort(url) || (GOOGLE_MAPS_HOST.test(url.hostname) && (url.hostname.startsWith('maps.') || /^\/maps(?:\/|$)/.test(url.pathname))));

/** Reads 20°49'28.6"N 105°21'06.4"E, the name Google gives to a dropped pin. */
function parseDegrees(text: string): Coordinates | null {
  const part = String.raw`(\d{1,3})°(\d{1,2})'(\d{1,2}(?:\.\d+)?)"`;
  const match = new RegExp(`^${part}([NS])[\\s,]*${part}([EW])$`).exec(text.trim());
  if (!match) return null;
  const value = (at: number, negative: string) =>
    (Number(match[at]) + Number(match[at + 1]) / 60 + Number(match[at + 2]) / 3600) * (match[at + 3] === negative ? -1 : 1);
  return coordinatesSchema.safeParse({ lat: value(1, 'S'), lng: value(5, 'W') }).data ?? null;
}

const readPair = (text: string) => parseCoordinates(text.replace(/^loc:/, '')) ?? parseDegrees(text);

function decode(text: string) {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    return text;
  }
}

/**
 * Finds the delivery point a Google Maps link states outright. The centre of the map ("/@lat,lng")
 * and place ids are never used: they can be streets away from the shop.
 */
export function parseMapsUrl(text: string): MapsUrl {
  let url: URL;
  try {
    url = new URL(text.trim().replace(/^http:/, 'https:'));
  } catch {
    return { kind: 'not-maps' };
  }
  if (!isMapsUrl(url)) return { kind: 'not-maps' };
  if (isShort(url)) return { kind: 'short' };
  const stated = ['q', 'query', 'destination'].flatMap((key) => url.searchParams.getAll(key));
  const path = /^\/maps\/(?:search|place)\/([^/]+)/.exec(url.pathname)?.[1];
  if (path) stated.push(decode(path));
  for (const candidate of stated) {
    const location = readPair(candidate);
    if (location) return { kind: 'coordinates', location };
  }
  return { kind: 'unclear' };
}

/** The same link written in two ways becomes one text. What is shared after "?" only says from where. */
export function normalizeMapsLink(link: string) {
  try {
    const url = new URL(link.trim().replace(/^http:/i, 'https:'));
    return isShort(url) ? `https://${url.hostname}${url.pathname.replace(/\/+$/, '')}` : url.href;
  } catch {
    return link.trim();
  }
}

/** Splits a free text note into the first Google Maps link and the words around it. */
export function splitMapsLink(note: string): { link: string | null; text: string } {
  let link: string | null = null;
  const text = note.replace(/https?:\/\/[^\s<>"]+/gi, (found) => {
    const url = found.replace(/[.,;)]+$/, '');
    if (parseMapsUrl(url).kind === 'not-maps') return found;
    link ??= url;
    return ' ';
  });
  return { link, text: text.replace(/[ \t]+/g, ' ').trim() };
}

const EARTH_RADIUS_M = 6_371_000;

/** Straight line, so always shorter than the road. */
export function distanceM(a: Coordinates, b: Coordinates) {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h))));
}

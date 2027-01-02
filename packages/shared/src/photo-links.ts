import { z } from 'zod';
import { type CustomerFileRow, MAX_IMPORT_ROWS } from './kiotviet.ts';

/** Where KiotViet keeps the pictures of customers. Nothing is fetched from anywhere else. */
const PICTURE_HOST = /^cdn\d*-retail-images\.kiotviet\.vn$/;

/** The address of a customer's picture at KiotViet, or null for anything else. */
export function readPhotoLink(text: string): string | null {
  const url = URL.parse(text.trim());
  return url?.protocol === 'https:' && !url.port && !url.username && PICTURE_HOST.test(url.hostname) ? url.href : null;
}

export interface PhotoLink {
  name: string;
  url: string;
}

/** Picture links of a customer file by customer code, written the way the app stores codes. */
export function photoLinksOf(rows: readonly CustomerFileRow[]): Map<string, PhotoLink> {
  const links = new Map<string, PhotoLink>();
  for (const { code, name, photo } of rows) {
    const url = readPhotoLink(photo);
    // Of two lines with one code only the first is imported.
    if (code && url && !links.has(code.toUpperCase())) links.set(code.toUpperCase(), { name, url });
  }
  return links;
}

export const missingPhotosInputSchema = z.object({ codes: z.array(z.string().max(2_000)).min(1).max(MAX_IMPORT_ROWS) });
/** Customers the app knows by these codes and has no photo of. */
export const missingPhotosSchema = z.array(z.object({ id: z.uuid(), code: z.string() }));
export type MissingPhoto = z.infer<typeof missingPhotosSchema>[number];

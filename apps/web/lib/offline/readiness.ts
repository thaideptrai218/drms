import type { DriverTrip } from '@drms/shared';
import { photoUrl } from '@/components/customers/customer-photo';
import { keepPhoto, readPhoto } from './device';

/** The same names as in public/sw.js. */
const CACHE = 'tai-xe';
const PAGE = '/tai-xe';

const assetsIn = (html: string) => [...new Set(html.replaceAll('&amp;', '&').match(/\/_next\/static\/[^"'\\\s<>)]+/g) ?? [])].sort();

/**
 * Puts the driving screen and everything it loads into the cache that the service worker reads.
 * Returns true when an older version was there, which means this page should be loaded again.
 */
export async function keepScreen(): Promise<boolean> {
  await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const load = async (path: string) => {
    const response = await fetch(path, { cache: path === PAGE ? 'no-store' : 'default' });
    if (!response.ok) throw new Error(`${path} did not load`);
    return response;
  };
  const cache = await caches.open(CACHE);
  const before = await cache.match(PAGE).then((old) => old?.text());
  const page = await load(PAGE);
  const assets = assetsIn(await page.clone().text());
  const absolute = (path: string, from = window.location.href) => new URL(path, from).href;
  const files = await Promise.all(
    assets.map(async (path) => {
      const response = await load(path);
      const url = absolute(path);
      await cache.put(url, response.clone());
      if (!new URL(url).pathname.endsWith('.css')) return [url];
      const fonts = [...(await response.text()).matchAll(/url\(["']?([^"')]+\.woff2[^"')]*)/g)].map(([, font]) => absolute(font!, url));
      await Promise.all(fonts.map(async (font) => cache.put(font, await load(font))));
      return [url, ...fonts];
    }),
  );
  // Last, because this is what makes the worker use the new version.
  await cache.put(PAGE, page);
  const wanted = new Set([absolute(PAGE), ...files.flat()]);
  for (const { url } of await cache.keys()) if (!wanted.has(url)) await cache.delete(url);
  return before !== undefined && assetsIn(before).join() !== assets.join();
}

/** From now on the newest version opens again. */
export const dropScreen = async () => void (await globalThis.caches?.delete(CACHE));

/** Returns how many photos are missing. They help to find a shop, but nobody has to wait for them. */
export async function keepPhotos(userId: string, { stops }: DriverTrip): Promise<number> {
  const missing = await Promise.all(
    stops.map(async ({ customerId, photo }) => {
      if (!photo || (await readPhoto(userId, customerId, photo))) return 0;
      try {
        const response = await fetch(photoUrl(customerId, photo));
        if (!response.ok) return 1;
        await keepPhoto(userId, customerId, photo, response.headers.get('content-type') ?? 'image/jpeg', await response.arrayBuffer());
        return 0;
      } catch {
        return 1;
      }
    }),
  );
  return missing.reduce<number>((sum, each) => sum + each, 0);
}

/** Asks the browser not to clear this site when the phone runs out of space. */
export const askToPersist = async () => (await navigator.storage?.persist?.().catch(() => false)) ?? false;

/*
 * Opens the driving screen without a network. It only reads the cache: the page itself fills it
 * while a trip is being prepared and empties it afterwards (lib/offline/readiness.ts). So a new
 * version of the app never replaces the one somebody is driving with, and no answer of the API is
 * ever kept here.
 */
const CACHE = 'tai-xe';
const PAGE = '/tai-xe';
const PATIENCE_MS = 8_000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(openPage(request, url));
  else if (url.pathname.startsWith('/_next/static/')) event.respondWith(fromCache(request.url).then((hit) => hit ?? fetch(request)));
});

const fromCache = (key) => caches.match(key, { cacheName: CACHE });

async function openPage(request, url) {
  const page = await fromCache(PAGE);
  if (!page) return fetch(request);
  if (url.pathname === PAGE) return page;
  // Every other screen needs a network. Without one, the trip is the only useful place to be.
  const tooSlow = new Promise((_, reject) => setTimeout(reject, PATIENCE_MS));
  return Promise.race([fetch(request), tooSlow]).catch(() => Response.redirect(PAGE));
}

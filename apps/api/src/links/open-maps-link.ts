import type { LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { BlockList, isIPv6, type LookupFunction } from 'node:net';
import { type Coordinates, isMapsUrl, parseMapsUrl } from '@drms/shared';

const MAX_HOPS = 5;
const TIMEOUT_MS = 5_000;

export type OpenedLink =
  | { kind: 'found'; location: Coordinates }
  /** Google answered, but the link does not state a point. */
  | { kind: 'unclear' }
  /** No usable answer; the same link may work later. */
  | { kind: 'unavailable' };

/** Asks for one address and returns where it redirects to, without reading the page. */
export type AskRedirect = (url: URL, signal: AbortSignal) => Promise<string | null>;
export type OpenMapsLink = (link: string) => Promise<OpenedLink>;

// Two lists, because a list with IPv6 ranges also judges IPv4 addresses by them.
const internalV4 = new BlockList();
const internalV6 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) internalV4.addSubnet(network, prefix, 'ipv4');
// Only global unicast is public in IPv6.
internalV6.addSubnet('::', 3, 'ipv6');
internalV6.addSubnet('4000::', 2, 'ipv6');
internalV6.addSubnet('8000::', 1, 'ipv6');

export const isPublicAddress = (address: string) => 
  isIPv6(address) ? !internalV6.check(address, 'ipv6') : !internalV4.check(address, 'ipv4');

/** Checks the very address the connection will use, so a second DNS answer cannot slip in. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }).then(
    (found: LookupAddress[]) => {
      const [first] = found;
      if (!first || !found.every(({ address }) => isPublicAddress(address))) callback(new Error('Address is not public.'), '', 4);
      else if (options.all) callback(null, found);
      else callback(null, first.address, first.family);
    },
    (error: NodeJS.ErrnoException) => callback(error, '', 4),
  );
};

export const askRedirect: AskRedirect = (url, signal) =>
  new Promise((resolve, reject) => {
    request(url, { lookup: publicLookup, signal, agent: false, headers: { 'user-agent': 'Mozilla/5.0' } }, (response) => {
      response.destroy();
      const status = response.statusCode ?? 0;
      if (status === 429 || status >= 500) reject(new Error(`Status ${status}`));
      else resolve(status >= 300 && status < 400 ? (response.headers.location ?? null) : null);
    })
      .on('error', reject)
      .end();
  });

/** Follows a Google Maps link until an address states coordinates. Never leaves Google's map hosts. */
export function createLinkOpener(ask: AskRedirect = askRedirect): OpenMapsLink {
  return async (link) => {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let current = link.trim().replace(/^http:/, 'https:');
    try {
      for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
        const parsed = parseMapsUrl(current);
        if (parsed.kind === 'coordinates') return { kind: 'found', location: parsed.location };
        if (parsed.kind === 'not-maps') return { kind: 'unclear' };
        const url = new URL(current);
        const next = await ask(url, signal);
        if (!next) return { kind: 'unclear' };
        const target = new URL(next, url);
        // Google's "are you a robot" page: the link itself may be fine.
        if (target.hostname.endsWith('google.com') && target.pathname.startsWith('/sorry')) return { kind: 'unavailable' };
        if (!isMapsUrl(target)) return { kind: 'unclear' };
        current = target.href;
      }
      return { kind: 'unclear' };
    } catch {
      return { kind: 'unavailable' };
    }
  };
}

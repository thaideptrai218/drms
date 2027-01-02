import { normalizeName } from '@drms/shared';

/** Address and region in one line. Many addresses from KiotViet name the region already. */
export function formatPlace(address: string, region: string) {
  const said = region && normalizeName(address).includes(normalizeName(region));
  return [address, !said && region].filter(Boolean).join(', ');
}

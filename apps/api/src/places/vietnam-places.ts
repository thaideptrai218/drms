import type { Province } from '@drms/shared';
import { normalizeName } from '@drms/shared';
import places from './vietnam-places.json' with { type: 'json' };

/**
 * Provinces and wards since July 2025, grouped by the district each ward lies in. Districts are no
 * longer official, but people still plan deliveries by them. Wards without one are under "".
 * From https://provinces.open-api.vn.
 */
const PLACES: Record<string, Record<string, string[]>> = places;

const UNIT = /^(?:Thành phố|Thị xã|Thị trấn|Huyện|Quận|Phường|Xã|Tỉnh|Đặc khu|TP\.?)\s+(?=\D)/i;
/** "Huyện Tân Lạc" is "Tân Lạc", but "Quận 1" stays. */
const shortName = (name: string) => name.trim().replace(UNIT, '');
const key = (name: string) => normalizeName(shortName(name));

const provinces = new Map(
  Object.entries(PLACES).map(([name, districts]) => {
    const wards = Object.entries(districts).flatMap(([district, names]) => names.map((ward) => ({ name: ward, district })));
    // A ward and a commune may share their short name, so the full names are entered last.
    const find = new Map([...wards.map((ward) => [key(ward.name), ward] as const), ...wards.map((ward) => [normalizeName(ward.name), ward] as const)]);
    return [key(name), { name, wards, find }];
  }),
);

export const listProvinces = (): Province[] =>
  [...provinces.values()].map(({ name, wards }) => ({ name, wards: wards.map(({ name: ward, district }) => ({ name: ward, near: shortName(district) })) }));

/** "phu tho" typed by hand becomes "Tỉnh Phú Thọ", as KiotViet writes it. Anything else stays. */
export const fullArea = (area: string) => provinces.get(key(area))?.name ?? area;

/**
 * What drivers call the place: the district. KiotViet writes either "Hòa Bình - Huyện Tân Lạc", or only
 * the province when the address follows the new division; then the ward tells. Empty when nothing is known.
 */
export function regionNameOf({ area, ward }: { area: string; ward: string }): string {
  const parts = area.split(/\s[-–]\s/).filter((part) => part.trim());
  const province = provinces.get(key(parts[0] ?? ''));
  if (parts.length > 1) return districtName(parts.at(-1)!);
  const known = ward ? (province?.find.get(normalizeName(ward)) ?? province?.find.get(key(ward))) : undefined;
  if (known) return known.district ? districtName(known.district) : shortName(known.name);
  return shortName(area) || ward.trim();
}

/** A town often has the name of its province, so it keeps a sign of being one. */
const districtName = (name: string) => (/^(?:thành phố|tp\.?)\s/i.test(name.trim()) ? `TP ${shortName(name)}` : shortName(name));

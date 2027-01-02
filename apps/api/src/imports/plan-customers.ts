import { type CustomerRow, fullAddress, type ImportItem, type ImportWarning, readPhone, splitMapsLink } from '@drms/shared';
import type { SeenCustomer } from '../db/schema/index.ts';
import { fullArea } from '../places/vietnam-places.ts';

export interface KnownCustomer {
  id: string;
  code: string | null;
  name: string;
  phone: string;
  address: string;
  ward: string;
  regionId: string | null;
  regionText: string;
  note: string;
  active: boolean;
  mapsLink: string | null;
  seen: SeenCustomer | null;
}

export interface CustomerFields {
  code: string;
  name: string;
  phone: string;
  address: string;
  ward: string;
  regionText: string;
  note: string;
}

export interface CustomerEntry {
  item: ImportItem;
  create?: CustomerFields & { mapsLink: string };
  update?: { id: string; fields: Partial<CustomerFields>; mapsLink?: string };
  /** What KiotViet says now, for a customer that exists. */
  seen?: { id: string; values: SeenCustomer };
}

const LABEL: Record<Exclude<keyof CustomerFields, 'code'>, string> = {
  name: 'tên',
  phone: 'điện thoại',
  address: 'địa chỉ',
  ward: 'phường, xã',
  regionText: 'khu vực',
  note: 'ghi chú',
};

export const toTitle = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A customer without any of it belongs to no region. */
export const placeWarnings = ({ region, ward }: { region: string; ward: string }): ImportWarning[] => (region || ward ? [] : ['region-unknown']);

export function phoneWarnings(text: string): ImportWarning[] {
  const { note } = readPhone(text);
  return note === 'zero-added' ? ['phone-fixed'] : note === 'odd' ? ['phone-odd'] : [];
}

/** Cells left empty keep what an earlier file said. */
export const mergeSeen = (seen: SeenCustomer | null, file: SeenCustomer): SeenCustomer => ({
  name: file.name || seen?.name || '',
  phone: file.phone || seen?.phone || '',
  address: file.address || seen?.address || '',
  ward: file.ward || seen?.ward || '',
  regionText: file.regionText || seen?.regionText || '',
  note: file.note || seen?.note || '',
  mapsLink: file.mapsLink || seen?.mapsLink || '',
});

/** Decides what each line of a customer file would do. Touches nothing, so it serves preview and import alike. */
export function planCustomers(rows: readonly CustomerRow[], known: readonly KnownCustomer[]) {
  const byCode = new Map(known.flatMap((customer) => (customer.code ? [[customer.code, customer] as const] : [])));
  const byPhone = new Map<string, { name: string }>(known.flatMap((customer) => (customer.phone ? [[customer.phone, customer] as const] : [])));
  const lineOf = new Map<string, number>();

  return rows.map((row): CustomerEntry => {
    const code = row.code.toUpperCase();
    const item: ImportItem = { row: row.row, code, name: row.name, outcome: 'rejected', detail: '', warnings: [], question: null };
    const earlier = lineOf.get(code);
    if (!code) return { item: { ...item, detail: 'Không có mã khách hàng.' } };
    if (!row.name) return { item: { ...item, detail: 'Không có tên.' } };
    if (earlier) return { item: { ...item, detail: `Trùng mã với dòng ${earlier}.` } };
    lineOf.set(code, row.row);

    const { link, text: note } = splitMapsLink(row.note);
    const mapsLink = link ?? '';
    const file: CustomerFields = {
      code,
      name: row.name.slice(0, 200),
      phone: readPhone(row.phone).phone.slice(0, 50),
      address: row.address.slice(0, 500),
      ward: row.ward.slice(0, 100),
      regionText: fullArea(row.region).slice(0, 200),
      note: note.slice(0, 1_000),
    };
    const warnings = [...phoneWarnings(row.phone), ...placeWarnings(row)];

    const existing = byCode.get(code);
    if (!existing) {
      if (!link) warnings.push('no-link');
      const twin = file.phone && byPhone.get(file.phone);
      if (twin) warnings.push('same-phone');
      byPhone.set(file.phone, file);
      return {
        item: { ...item, outcome: 'new', warnings, detail: twin ? `Trùng số điện thoại với ${twin.name}.` : '' },
        create: { ...file, mapsLink },
      };
    }

    const values = mergeSeen(existing.seen, { ...file, mapsLink });
    const seen = { id: existing.id, values };
    // An empty cell means KiotViet does not know, not that our value is wrong. A cell that says the
    // same as last time is no news either: whoever changed it here since then was right to.
    const isNews = (key: keyof typeof LABEL) => file[key] !== '' && file[key] !== existing.seen?.[key] && file[key] !== existing[key];
    const fields: Partial<CustomerFields> = {};
    for (const key of Object.keys(LABEL) as (keyof typeof LABEL)[]) if (isNews(key)) fields[key] = file[key];
    // Addresses used to be kept together with the ward.
    if (existing.seen && existing.seen.ward === undefined && existing.seen.address === fullAddress(row.address, row.ward).slice(0, 500)) delete fields.address;
    const newLink = mapsLink && mapsLink !== existing.seen?.mapsLink && mapsLink !== existing.mapsLink ? mapsLink : undefined;
    if (!mapsLink && !existing.mapsLink) warnings.push('no-link');
    const changes = [...(Object.keys(LABEL) as (keyof typeof LABEL)[]).filter((key) => key in fields).map((key) => LABEL[key]), ...(newLink ? ['vị trí'] : [])];
    if (!changes.length) return { item: { ...item, outcome: 'unchanged', warnings }, seen };
    return {
      item: { ...item, outcome: 'updated', warnings, detail: `Cập nhật ${changes.join(', ')}.` },
      seen,
      update: { id: existing.id, fields, mapsLink: newLink },
    };
  });
}

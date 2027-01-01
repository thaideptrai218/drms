import {
  groupInvoiceRows,
  type ImportItem,
  INVOICE_STATUS,
  type InvoiceGroup,
  type InvoiceRow,
  type InvoiceStatus,
  isCancelledStatus,
  normalizeName,
  readCorrection,
  readPhone,
} from '@drms/shared';
import type { SeenInvoice } from '../db/schema/index.ts';
import { type CustomerFields, fullAddress, type KnownCustomer, phoneWarnings } from './plan-customers.ts';

export interface KnownInvoice {
  id: string;
  code: string;
  status: InvoiceStatus;
  customerId: string;
  customerName: string;
  pointKey: string;
  note: string;
  date: string;
  seen: SeenInvoice | null;
  /** The trip it is in, when that has not left and this person may change it. */
  trip: { name: string; holder: string } | null;
}

/** An address other than the customer's own. */
export interface OtherPoint {
  key: string;
  name: string;
  phone: string;
  address: string;
}

export interface InvoiceEntry {
  item: ImportItem;
  /** `point` is null for the customer's own address. */
  create?: { code: string; customerCode: string; point: OtherPoint | null; note: string; date: string };
  /** Only what has to change. A new customer always comes with a point. */
  update?: { id: string; customerCode: string; customerChanges: boolean; point?: OtherPoint | null; note?: string; date?: string };
  /** What KiotViet says now; `id` is missing for a new invoice. */
  seen?: { id?: string; values: SeenInvoice };
  /** Created together with the invoice when its code is new. */
  newCustomer?: CustomerFields;
  cancelId?: string;
  /** The cancelled or replaced invoice has to leave its trip first. */
  leavesTrip?: string;
  /** Code of the invoice that gets its place in the trip. */
  successor?: string;
  /** Code of the invoice this one takes the place of. */
  replaces?: string;
}

interface Known {
  invoices: readonly KnownInvoice[];
  customers: readonly (KnownCustomer & { hasLocation: boolean })[];
  findRegion: (text: string) => string | null;
}

const differ = (a: string, b: string) => a !== '' && b !== '' && normalizeName(a) !== normalizeName(b);

/** Where the file wants it delivered. `stated` is false when it says nothing about that. */
function readRecipient(group: InvoiceGroup): { stated: boolean; point: OtherPoint | null; remark: string } {
  const phone = readPhone(group.recipientPhone).phone;
  const street = group.recipientAddress;
  // Hamlets share names, so "Xóm 3" in another ward is another place.
  const elsewhere =
    (street !== '' && normalizeName(street) !== normalizeName(group.address)) ||
    differ(group.recipientWard, group.ward) ||
    differ(group.recipientRegion, group.region);
  if (elsewhere) {
    const address = fullAddress(street, group.recipientWard, group.recipientRegion).slice(0, 500);
    return {
      stated: true,
      point: {
        key: normalizeName(address),
        name: (group.recipientName || group.name).slice(0, 200),
        phone: (phone || readPhone(group.phone).phone).slice(0, 50),
        address,
      },
      remark: '',
    };
  }
  const otherName = differ(group.recipientName, group.name) ? group.recipientName : '';
  const otherPhone = phone && phone !== readPhone(group.phone).phone ? phone : '';
  const who = [otherName, otherPhone].filter(Boolean).join(', ');
  return { stated: street !== '', point: null, remark: who && `Người nhận: ${who}` };
}

/**
 * Decides what each invoice of a file would do. `answers` holds the replies to questions by invoice
 * code; without it (preview) open questions are returned, with it an unanswered one blocks the invoice.
 */
export function planInvoices(rows: readonly InvoiceRow[], known: Known, answers?: Record<string, boolean>): InvoiceEntry[] {
  const groups = groupInvoiceRows(rows);
  const byCode = new Map(known.invoices.map((invoice) => [invoice.code, invoice]));
  const customers = new Map(known.customers.flatMap((customer) => (customer.code ? [[customer.code, customer] as const] : [])));
  const phones = new Map(known.customers.flatMap((customer) => (customer.phone ? [[customer.phone, customer.name] as const] : [])));
  const findVersions = correctionFinder(groups, known.invoices);
  const introduced = new Set<string>();

  return groups.map((group): InvoiceEntry => {
    const { code } = group;
    // Copies of `item` share its list of warnings, so adding to the list reaches them all.
    const item: ImportItem = { row: group.row, code, name: group.name, outcome: 'rejected', detail: '', warnings: [], question: null };
    const reject = (detail: string) => ({ item: { ...item, detail } });
    if (!code) return reject('Không có mã hóa đơn.');
    if (code.length > 50) return reject('Mã hóa đơn quá dài.');

    const existing = byCode.get(code);
    const here = existing && INVOICE_STATUS[existing.status].toLowerCase();
    if (isCancelledStatus(group.status)) {
      if (!existing) return { item: { ...item, outcome: 'already-cancelled' } };
      if (existing.status === 'cancelled') return { item: { ...item, outcome: 'unchanged' } };
      if (existing.status === 'waiting' || existing.status === 'not_needed') {
        return { item: { ...item, outcome: 'cancelled' }, cancelId: existing.id };
      }
      if (existing.trip) {
        if (answers && answers[code] === undefined) return reject('Chưa trả lời có bỏ khỏi chuyến không.');
        const { name, holder } = existing.trip;
        if (answers?.[code] !== false) {
          const successor = findVersions(code).next;
          const place = `đang ở chuyến "${name}" của ${holder}`;
          const question = successor
            ? { text: `KiotViet đã hủy ${code} và thay bằng ${successor}. Tờ cũ ${place}. Đổi sang tờ mới?`, yes: 'Đổi sang tờ mới', no: 'Giữ tờ cũ' }
            : { text: `KiotViet đã hủy ${code}, nhưng tờ này ${place}. Bỏ khỏi chuyến?`, yes: 'Bỏ khỏi chuyến', no: 'Giữ trong chuyến' };
          return { item: { ...item, outcome: 'cancelled', question }, cancelId: existing.id, leavesTrip: existing.id, successor };
        }
      }
      const detail = `KiotViet đã hủy, nhưng ở đây tờ này ${here}. Kiểm tra lại.`;
      return { item: { ...item, outcome: 'unchanged', detail, warnings: ['not-changed'] } };
    }
    if (!group.date) return reject('Không đọc được ngày ở cột Thời gian.');
    const customerCode = group.customerCode.toUpperCase();
    if (!customerCode || !group.name) return reject('Khách lẻ, không có mã khách. Nếu cần giao thì tạo hóa đơn bằng tay.');

    const customer = customers.get(customerCode);
    const { stated, point, remark } = readRecipient(group);
    const note = [remark, group.note].filter(Boolean).join('. ').slice(0, 1_000);
    const { date } = group;
    const pointKey = stated ? (point?.key ?? '') : null;
    return existing ? planExisting(existing) : planNew();

    function planExisting({ id, seen, ...current }: KnownInvoice): InvoiceEntry {
      // As with customers: what the previous file already said is no news.
      const sameCustomer = current.customerId === customer?.id;
      const asks = !sameCustomer && seen?.customerCode !== customerCode;
      const customerChanges = asks && answers?.[code] !== false;
      const pointChanges = sameCustomer && pointKey !== null && pointKey !== seen?.pointKey && pointKey !== current.pointKey;
      const noteChanges = note !== '' && note !== seen?.note && note !== current.note;
      const dateChanges = date !== seen?.date && date !== current.date;
      const changes = [
        ...(customerChanges ? ['khách'] : []),
        ...(pointChanges ? ['địa chỉ giao'] : []),
        ...(noteChanges ? ['ghi chú'] : []),
        ...(dateChanges ? ['ngày'] : []),
      ];
      if (current.status !== 'waiting') {
        if (!changes.length) return { item: { ...item, outcome: 'unchanged' } };
        const detail = `KiotViet có thay đổi ${changes.join(', ')}, nhưng ở đây tờ này ${here} nên giữ nguyên.`;
        return { item: { ...item, outcome: 'unchanged', detail, warnings: ['not-changed'] } };
      }
      if (asks && answers && answers[code] === undefined) return reject('Chưa trả lời câu hỏi về khách.');

      const values = { customerCode, pointKey: pointKey ?? seen?.pointKey ?? null, note: note || (seen?.note ?? ''), date };
      const entry: InvoiceEntry = { item: { ...item, outcome: 'unchanged' }, seen: { id, values } };
      if (!changes.length) return entry;
      entry.item = { ...item, outcome: 'updated', detail: `Cập nhật ${changes.join(', ')}.` };
      if (asks) {
        entry.item.question = {
          text: `${code} ở đây ghi khách "${current.customerName}", trong file ghi "${group.name}". Lấy theo file?`,
          yes: 'Lấy theo file',
          no: 'Giữ như cũ',
        };
      }
      entry.update = {
        id,
        customerCode,
        customerChanges,
        ...((customerChanges || pointChanges) && { point }),
        ...(noteChanges && { note }),
        ...(dateChanges && { date }),
      };
      return { ...entry, ...(customerChanges && introduce()) };
    }

    function planNew(): InvoiceEntry {
      const { previous, newer } = findVersions(code);
      if (newer) return reject(`Ở đây đã có bản sửa mới hơn là ${newer}.`);
      const old = previous ? byCode.get(previous) : undefined;
      const asksToReplace = previous !== undefined && (!old || old.status === 'waiting' || old.trip !== null);
      if (asksToReplace && answers && answers[code] === undefined) return reject(`Chưa trả lời có thay ${previous} không.`);

      const entry: InvoiceEntry = {
        item: { ...item, outcome: 'new' },
        create: { code, customerCode, point, note, date },
        seen: { values: { customerCode, pointKey, note, date } },
        ...introduce(),
      };
      if (customer && !customer.active) entry.item.detail = 'Khách đang ẩn, sẽ hiện lại trong sổ.';
      if (point) item.warnings.push('other-address');
      if (point || !customer?.hasLocation) item.warnings.push('no-location');
      if (old && !asksToReplace && (old.status === 'in_trip' || old.status === 'delivered')) {
        entry.item.detail = `Là bản sửa của ${previous}, tờ đó ${INVOICE_STATUS[old.status].toLowerCase()}. Kiểm tra lại.`;
        item.warnings.push('not-changed');
      }
      if (asksToReplace) {
        const where = old?.trip ? `, đang ở chuyến "${old.trip.name}" của ${old.trip.holder}` : '';
        entry.item.question = { text: `${code} là bản sửa của ${previous}${where}. Thay tờ cũ?`, yes: 'Thay tờ cũ', no: 'Giữ cả hai' };
        if (answers?.[code]) {
          entry.replaces = previous;
          if (old?.trip) {
            entry.leavesTrip = old.id;
            entry.successor = code;
          }
        }
      }
      return entry;
    }

    /** The customer of this invoice, when nobody has met the code before. */
    function introduce(): Pick<InvoiceEntry, 'newCustomer'> {
      if (customer || introduced.has(customerCode)) return {};
      introduced.add(customerCode);
      const phone = readPhone(group.phone).phone.slice(0, 50);
      const twin = phone && phones.get(phone);
      item.warnings.push('new-customer', ...phoneWarnings(group.phone), ...(twin ? (['same-phone'] as const) : []));
      const regionId = group.region ? known.findRegion(group.region) : null;
      if (group.region && !regionId) item.warnings.push('region-unknown');
      return {
        newCustomer: {
          code: customerCode,
          name: group.name.slice(0, 200),
          phone,
          address: fullAddress(group.address, group.ward).slice(0, 500),
          regionId,
          regionText: group.region.slice(0, 200),
          note: '',
        },
      };
    }
  });
}

/**
 * KiotViet writes corrections as HD5.01, HD5.02 and so on. For a new code this finds the version just
 * before it, here or in the same file, and any newer one already here. Cancelled ones do not count.
 * `next` is the newest version above it, for one that was cancelled because it was corrected.
 */
function correctionFinder(groups: readonly InvoiceGroup[], invoices: readonly KnownInvoice[]) {
  const cancelled = new Set(groups.filter(({ status }) => isCancelledStatus(status)).map(({ code }) => code));
  const saved = new Set(invoices.filter(({ code, status }) => status !== 'cancelled' && !cancelled.has(code)).map(({ code }) => code));
  const gone = new Set(invoices.filter(({ status }) => status === 'cancelled').map(({ code }) => code));
  const families = new Map<string, { code: string; revision: number }[]>();
  for (const code of new Set([...saved, ...groups.map((group) => group.code)])) {
    if (!code || cancelled.has(code) || gone.has(code)) continue;
    const { base, revision } = readCorrection(code);
    const family = families.get(base);
    if (family) family.push({ code, revision });
    else families.set(base, [{ code, revision }]);
  }
  for (const family of families.values()) family.sort((a, b) => b.revision - a.revision);

  return (code: string) => {
    const { base, revision } = readCorrection(code);
    const family = families.get(base) ?? [];
    return {
      previous: family.find((other) => other.revision < revision)?.code,
      newer: family.find((other) => other.revision > revision && saved.has(other.code))?.code,
      next: family.find((other) => other.revision > revision)?.code,
    };
  };
}

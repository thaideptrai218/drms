import { z } from 'zod';
import { normalizeName } from './normalize-name.ts';
import { readCellDate } from './vietnam-time.ts';

export const MAX_IMPORT_ROWS = 5_000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** Only these columns are read. Money, goods, identity papers and bank details never leave the phone. */
const CUSTOMER_COLUMNS = {
  code: 'Mã khách hàng',
  name: 'Tên khách hàng',
  phone: 'Điện thoại',
  address: 'Địa chỉ',
  region: 'Khu vực giao hàng',
  ward: 'Phường/Xã',
  note: 'Ghi chú',
  /** Not in KiotViet's own file; added by whoever collects the links. */
  photo: 'Link ảnh',
} as const;

const INVOICE_COLUMNS = {
  code: 'Mã hóa đơn',
  date: 'Thời gian',
  status: 'Trạng thái',
  customerCode: 'Mã khách hàng',
  name: 'Tên khách hàng',
  phone: 'Điện thoại',
  address: 'Địa chỉ (Khách hàng)',
  region: 'Khu vực (Khách hàng)',
  ward: 'Phường/Xã (Khách hàng)',
  recipientName: 'Người nhận',
  recipientPhone: 'Điện thoại (Người nhận)',
  recipientAddress: 'Địa chỉ (Người nhận)',
  recipientRegion: 'Khu vực (Người nhận)',
  recipientWard: 'Phường/Xã (Người nhận)',
  note: 'Ghi chú giao hàng',
} as const;

const REQUIRED = {
  customers: ['code', 'name', 'phone', 'address', 'note'],
  invoices: ['code', 'date', 'status', 'customerCode', 'name', 'phone', 'address'],
} as const;

const cell = z.string().max(2_000);
const cells = <Key extends string>(columns: Record<Key, string>) =>
  Object.fromEntries(Object.keys(columns).map((key) => [key, cell])) as Record<Key, typeof cell>;
/** `row` is the line number shown by Excel. */
const row = z.int().positive();

/** The picture stays out: the device that reads the file copies it, not the server. */
export const customerRowSchema = z.object({ row, ...cells(CUSTOMER_COLUMNS) }).omit({ photo: true });
export type CustomerRow = z.infer<typeof customerRowSchema>;
export type CustomerFileRow = CustomerRow & { photo: string };

export const invoiceRowSchema = z.object({
  row,
  ...cells(INVOICE_COLUMNS),
  /** Empty when the cell could not be read as a date. */
  date: z.iso.date().or(z.literal('')),
});
export type InvoiceRow = z.infer<typeof invoiceRowSchema>;

export class SheetError extends Error {}

/** By field: the name of the column to read it from, or null when the file has no such column. */
export type ColumnMapping = Readonly<Record<string, string | null>>;

export interface SheetField {
  key: string;
  /** What KiotViet calls it. */
  label: string;
  need: 'always' | 'answer' | 'optional';
}

/** The file has other column names; a person can say which is which. */
export class MissingColumnsError extends SheetError {
  constructor(
    message: string,
    readonly headers: string[],
    readonly fields: SheetField[],
  ) {
    super(message);
  }
}

/** Without these there is nothing to import. Other required columns may be missing when a person says so. */
const ALWAYS = ['code', 'name', 'date', 'customerCode'];

const text = (value: unknown) => (value === null || value === undefined ? '' : value instanceof Date ? '' : String(value)).trim().slice(0, 2_000);

/** Finds columns by name, since KiotViet lets people reorder and hide them. */
function readTable<Key extends string>(
  table: readonly (readonly unknown[])[],
  columns: Record<Key, string>,
  required: readonly NoInfer<Key>[],
  mapping: ColumnMapping,
) {
  const header = (table[0] ?? []).map((name) => normalizeName(text(name)));
  const at = (key: Key) => {
    const own = header.indexOf(normalizeName(columns[key]));
    const named = mapping[key];
    return own < 0 && named ? header.indexOf(normalizeName(named)) : own;
  };
  const allowed = (key: Key) => mapping[key] === null && !ALWAYS.includes(key);
  const missing = required.filter((key) => at(key) < 0 && !allowed(key)).map((key) => `"${columns[key]}"`);
  if (missing.length) {
    const headers = [...new Set((table[0] ?? []).map(text).filter(Boolean))];
    const need = (key: Key) => (!required.includes(key) ? 'optional' : ALWAYS.includes(key) ? 'always' : 'answer');
    const fields = (Object.keys(columns) as Key[]).map((key) => ({ key, label: columns[key], need: need(key) }) as const);
    throw new MissingColumnsError(`File thiếu cột ${missing.join(', ')}.`, headers, fields);
  }
  const body = table.slice(1);
  if (body.length > MAX_IMPORT_ROWS) {
    throw new SheetError(`File có ${body.length} dòng, tối đa ${MAX_IMPORT_ROWS}. Xuất ít ngày hơn rồi nhập từng file.`);
  }
  const keys = Object.keys(columns) as Key[];
  return body
    .map((values, index) => ({ row: index + 2, value: (key: Key): unknown => (at(key) < 0 ? null : values[at(key)]) }))
    .filter(({ value }) => keys.some((key) => text(value(key)) || value(key) instanceof Date))
    .map(({ row: line, value }) => ({ line, value, texts: Object.fromEntries(keys.map((key) => [key, text(value(key))])) as Record<Key, string> }));
}

const has = (table: readonly (readonly unknown[])[], column: string) =>
  (table[0] ?? []).some((name) => normalizeName(text(name)) === normalizeName(column));

export function readCustomerTable(table: readonly (readonly unknown[])[], mapping: ColumnMapping = {}): CustomerFileRow[] {
  if (has(table, INVOICE_COLUMNS.code)) throw new SheetError('Đây là file hóa đơn. Mở tab Hóa đơn rồi chọn Nhập Excel.');
  return readTable(table, CUSTOMER_COLUMNS, REQUIRED.customers, mapping).map(({ line, texts }) => ({ row: line, ...texts }));
}

export function readInvoiceTable(table: readonly (readonly unknown[])[], mapping: ColumnMapping = {}): InvoiceRow[] {
  if (!has(table, INVOICE_COLUMNS.code) && has(table, CUSTOMER_COLUMNS.region)) {
    throw new SheetError('Đây là file khách. Mở tab Khách rồi chọn Nhập Excel.');
  }
  return readTable(table, INVOICE_COLUMNS, REQUIRED.invoices, mapping).map(({ line, texts, value }) => ({
    row: line,
    ...texts,
    date: readCellDate(value('date')) ?? '',
  }));
}

export interface InvoiceGroup extends InvoiceRow {
  rows: number[];
}

/** KiotViet writes one line per product; an invoice is all lines with its code. */
export function groupInvoiceRows(rows: readonly InvoiceRow[]): InvoiceGroup[] {
  const groups = new Map<string, InvoiceGroup>();
  for (const line of rows) {
    const key = line.code.toUpperCase();
    // Lines without a code stay apart so that each can be reported.
    const group = key ? groups.get(key) : undefined;
    if (group) group.rows.push(line.row);
    else groups.set(key || `#${line.row}`, { ...line, code: key, rows: [line.row] });
  }
  return [...groups.values()];
}

/** One line per invoice is enough for the server, and keeps the upload small. */
export const uniqueInvoiceRows = (rows: readonly InvoiceRow[]): InvoiceRow[] =>
  groupInvoiceRows(rows).map(({ rows: _rows, ...line }) => line);

/** A whole word, because "chuyển" also contains "huy". */
export const isCancelledStatus = (status: string) => /\bhuy\b/.test(normalizeName(status));

/** "HD000519.01" is KiotViet's corrected copy of "HD000519". */
export function readCorrection(code: string): { base: string; revision: number } {
  const match = /^(.+?)\.(\d{1,2})$/.exec(code);
  return match ? { base: match[1]!, revision: Number(match[2]) } : { base: code, revision: 0 };
}

/** Lets people type only the last digits printed on the paper. */
export const completeInvoiceCode = (typed: string) => {
  const code = typed.trim().toUpperCase().replace(/\s+/g, '');
  return /^\d{1,6}$/.test(code) ? `HD${code.padStart(6, '0')}` : code;
};

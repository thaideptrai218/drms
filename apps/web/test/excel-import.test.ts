import { type ImportItem, readCustomerTable, readInvoiceTable, SheetError } from '@drms/shared';
import { strToU8, zipSync } from 'fflate';
import { expect, it } from 'vitest';
import { fitInside } from '../lib/compress-photo.ts';
import { readExcel } from '../lib/excel-reader.ts';
import { countChanges, groupItems } from '../lib/import-groups.ts';

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

const COLUMNS = ['Mã khách hàng', 'Tên khách hàng', 'Điện thoại', 'Địa chỉ', 'Ghi chú'];

/** A small workbook with text cells only. */
function workbook(table: string[][]) {
  const rows = table
    .map((cells, r) => `<row r="${r + 1}">${cells.map((text, c) => `<c r="${String.fromCharCode(65 + c)}${r + 1}" t="inlineStr"><is><t>${text}</t></is></c>`).join('')}</row>`)
    .join('');
  const files = {
    '[Content_Types].xml': `<Types xmlns="${PACKAGE}/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>`,
    'xl/workbook.xml': `<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets><sheet name="Sheet" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELS}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${MAIN}"><sheetData>${rows}</sheetData></worksheet>`,
  };
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([name, xml]) => [name, strToU8(`<?xml version="1.0" encoding="UTF-8"?>${xml}`)])));
  return new File([zip as BlobPart], 'mau.xlsx');
}

it('reads the columns of a KiotViet file by name', async () => {
  const file = workbook([
    ['Loại khách', ...COLUMNS],
    ['Cá nhân', 'KH1', 'Cửa hàng Mẫu', '0900000001'],
  ]);
  expect(await readExcel(file, readCustomerTable)).toMatchObject([{ row: 2, code: 'KH1', name: 'Cửa hàng Mẫu', phone: '0900000001' }]);
});

it.each([
  ['another kind of file', new File(['%PDF-1.7'], 'a.pdf'), /\.xlsx/],
  ['a damaged file', new File(['PK garbage'], 'a.xlsx'), /\.xlsx/],
  ['a file without lines', workbook([COLUMNS]), /không có dòng/],
  ['a file without the needed columns', workbook([['Cột lạ'], ['1']]), /thiếu cột/],
  ['a file that is too big', new File([new Uint8Array(6 * 1024 * 1024)], 'a.xlsx'), /5 MB/],
])('explains %s', async (_name, file, message) => {
  const failure = await readExcel(file, readCustomerTable).catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(SheetError);
  expect((failure as Error).message).toMatch(message);
});

it('sends a customer file given as invoices to the right screen', async () => {
  const file = workbook([['Mã khách hàng', 'Tên khách hàng', 'Khu vực giao hàng'], ['KH1', 'Mẫu', 'x']]);
  await expect(readExcel(file, readInvoiceTable)).rejects.toBeInstanceOf(SheetError);
});

it('groups lines by what needs attention and counts only real changes', () => {
  const item = (outcome: ImportItem['outcome'], warnings: ImportItem['warnings'] = []): ImportItem => ({
    row: 1, code: 'HD1', name: 'Mẫu', outcome, detail: '', warnings, question: null,
  });
  const items = [item('new', ['new-customer', 'no-location']), item('updated'), item('cancelled'), item('unchanged'), item('already-cancelled'), item('rejected')];
  const { good, check, skipped } = groupItems(items, 'invoices');
  expect(good.map((group) => group.id)).toEqual(['new', 'new-customer', 'updated']);
  expect(check.map((group) => group.id)).toEqual(['rejected', 'cancelled', 'no-location']);
  expect(skipped.map((group) => group.id)).toEqual(['unchanged', 'already-cancelled']);
  expect(countChanges(items)).toBe(3);
});

it('shrinks a photo without stretching it', () => {
  expect(fitInside(4000, 3000, 1024)).toEqual({ width: 1024, height: 768 });
  expect(fitInside(300, 200, 1024)).toEqual({ width: 300, height: 200 });
});

import { expect, it } from 'vitest';
import {
  completeInvoiceCode,
  readCorrection,
  distanceM,
  formatDate,
  groupInvoiceRows,
  MAX_IMPORT_ROWS,
  parseMapsUrl,
  photoLinksOf,
  readCellDate,
  readCustomerTable,
  readInvoiceTable,
  readPhotoLink,
  readPhone,
  splitMapsLink,
  vietnamDate,
} from '../src/index.ts';

const at = (lat: number, lng: number) => ({ kind: 'coordinates', location: { lat, lng } });

it.each([
  ['https://www.google.com/maps?q=20.8000,105.3300', at(20.8, 105.33)],
  ['https://maps.google.com?q=20.8257,105.3518&entry=gps&g_st=ic', at(20.8257, 105.3518)],
  ['http://maps.google.com/maps?q=loc:20.8,105.33', at(20.8, 105.33)],
  ['https://www.google.com/maps/search/?api=1&query=20.8000%2C105.3300', at(20.8, 105.33)],
  ['https://www.google.com/maps/dir/?api=1&destination=20.8000%2C105.3300', at(20.8, 105.33)],
  ['https://www.google.com/maps/search/20.8,+105.33?entry=tts', at(20.8, 105.33)],
  ['https://www.google.com/maps/place/20.8,105.33/@20.9,105.9,17z', at(20.8, 105.33)],
  ['https://maps.app.goo.gl/abc', { kind: 'short' }],
  ['https://goo.gl/maps/abc', { kind: 'short' }],
  ['https://www.google.com/maps/@20.8,105.33,17z', { kind: 'unclear' }],
  ['https://www.google.com/maps/place/Cua+hang/@20.8,105.33,17z/data=!4m2!3m1!1s0x31:0x9', { kind: 'unclear' }],
  ['https://www.google.com/maps?q=Cua+hang+mau&ll=20.8,105.33', { kind: 'unclear' }],
  ['https://www.google.com/search?q=20.8,105.33', { kind: 'not-maps' }],
  ['https://www.google.com.evil.example/maps?q=20.8,105.33', { kind: 'not-maps' }],
  ['https://maps.app.goo.gl:8443/abc', { kind: 'not-maps' }],
  ['https://a:b@maps.app.goo.gl/abc', { kind: 'not-maps' }],
  ['javascript:alert(1)', { kind: 'not-maps' }],
  ['', { kind: 'not-maps' }],
])('reads %s', (url, expected) => {
  expect(parseMapsUrl(url)).toEqual(expected);
});

it('reads a dropped pin written in degrees', () => {
  const url = `https://www.google.com/maps/place/${encodeURIComponent(`20°49'12.0"N 105°19'48.0"E`)}/@1,2,17z`;
  const result = parseMapsUrl(url);
  expect(result.kind === 'coordinates' && distanceM(result.location, { lat: 20.82, lng: 105.33 })).toBeLessThan(2);
});

it('takes the first map link out of a note and keeps the words', () => {
  expect(splitMapsLink('Cổng sau https://maps.app.goo.gl/one. Gọi trước https://maps.app.goo.gl/two')).toEqual({
    link: 'https://maps.app.goo.gl/one',
    text: 'Cổng sau Gọi trước',
  });
  expect(splitMapsLink('Xem https://facebook.com/shop')).toEqual({ link: null, text: 'Xem https://facebook.com/shop' });
});

it('turns coordinates in a note into a link that states them', () => {
  const link = 'https://www.google.com/maps?q=20.812345,105.312345';
  expect(splitMapsLink('20.812345,105.312345')).toEqual({ link, text: '' });
  expect(splitMapsLink('Cổng sau 20.812345, 105.312345')).toEqual({ link, text: 'Cổng sau' });
  expect(parseMapsUrl(link)).toEqual(at(20.812345, 105.312345));
  // A link that somebody shared goes first.
  expect(splitMapsLink('20.812345,105.312345 https://maps.app.goo.gl/one').link).toBe('https://maps.app.goo.gl/one');
});

it.each([
  ['0900000001', '0900000001', 'ok'],
  ['900000001', '0900000001', 'zero-added'],
  ['+84 900 000 001', '0900000001', 'ok'],
  ['84900000001', '0900000001', 'ok'],
  ['0900.000.001', '0900000001', 'ok'],
  ['0900 000 001 - 0900000002', '0900000001', 'odd'],
  ['hỏi chị Lan', 'hỏi chị Lan', 'odd'],
  ['', '', 'ok'],
])('reads phone %s', (typed, phone, note) => {
  expect(readPhone(typed)).toEqual({ phone, note });
});

it('reads dates in Vietnamese order and time', () => {
  expect(readCellDate(new Date('2027-01-01T21:52:07Z'))).toBe('2027-01-01');
  expect(readCellDate('02/01/2027 08:15:00')).toBe('2027-01-02');
  expect(readCellDate('31/02/2027')).toBeNull();
  expect(readCellDate(46_389)).toBe('2027-01-02');
  expect(vietnamDate(new Date('2027-01-01T17:30:00Z'))).toBe('2027-01-02');
  expect([formatDate('2027-01-02', '2027-02-01'), formatDate('2026-12-31', '2027-02-01')]).toEqual(['02/01', '31/12/2026']);
});

const INVOICE_HEADER = ['Trạng thái', 'Mã hóa đơn', 'Thời gian', 'Mã khách hàng', 'Tên khách hàng', 'Điện thoại', 'Địa chỉ (Khách hàng)', 'Tổng tiền hàng', 'Tên hàng'];

it('groups product lines into invoices and drops money and goods', () => {
  const line = ['Hoàn thành', 'HD000001', new Date('2027-01-02T08:00:00Z'), 'KH1', 'Cửa hàng mẫu', 900000001, 'Địa chỉ mẫu'];
  const rows = readInvoiceTable([INVOICE_HEADER, [...line, 125000, 'Bút'], [...line, 99000, 'Vở'], [null, null]]);
  expect(rows).toHaveLength(2);
  expect(JSON.stringify(rows)).not.toMatch(/125000|99000|Bút|Vở/);
  const [invoice, ...rest] = groupInvoiceRows(rows);
  expect(rest).toEqual([]);
  expect(invoice).toMatchObject({ code: 'HD000001', rows: [2, 3], date: '2027-01-02', phone: '900000001', recipientName: '' });
});

it('reads picture links only from the store of KiotViet', () => {
  const store = 'https://cdn2-retail-images.kiotviet.vn/2027/01/01/thu/avatar-1.jpg';
  const header = ['Mã khách hàng', 'Tên khách hàng', 'Điện thoại', 'Địa chỉ', 'Ghi chú', 'Link ảnh'];
  const line = (code: string, photo: string | null) => [code, `Cửa hàng ${code}`, '', '', '', photo];
  const links = photoLinksOf(readCustomerTable([header, line('kh1', store), line('KH1', `${store}?2`), line('KH2', null), line('KH3', 'https://example.com/a.jpg')]));
  expect([...links]).toEqual([['KH1', { name: 'Cửa hàng kh1', url: store }]]);
  for (const bad of ['', 'a.jpg', store.replace('https', 'http'), store.replace('.vn/', '.vn.example.com/'), store.replace('.vn/', '.vn:8443/')]) {
    expect(readPhotoLink(bad)).toBeNull();
  }
  expect(readCustomerTable([header.slice(0, 5), line('KH1', null).slice(0, 5)])[0]!.photo).toBe('');
});

it('explains a wrong, incomplete or oversized file', () => {
  const customers = ['Mã khách hàng', 'Tên khách hàng', 'Điện thoại', 'Địa chỉ', 'Khu vực giao hàng', 'Ghi chú'];
  expect(() => readCustomerTable([INVOICE_HEADER])).toThrow('file hóa đơn');
  expect(() => readInvoiceTable([customers])).toThrow('file khách');
  expect(() => readCustomerTable([customers.slice(1)])).toThrow('"Mã khách hàng"');
  expect(() => readCustomerTable([])).toThrow('thiếu cột');
  expect(() => readCustomerTable([customers, ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, () => ['a'])])).toThrow('tối đa');
});

it('completes typed invoice codes and recognizes corrected ones', () => {
  expect(['542', 'hd000542', 'HD000542.01'].map(completeInvoiceCode)).toEqual(['HD000542', 'HD000542', 'HD000542.01']);
  expect(readCorrection('HD000519.02')).toEqual({ base: 'HD000519', revision: 2 });
  expect(readCorrection('HD000519')).toEqual({ base: 'HD000519', revision: 0 });
});

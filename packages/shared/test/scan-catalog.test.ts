import { describe, expect, it } from 'vitest';
import { type CatalogInvoice, type CatalogPoint, findByLink, findNear, readScannedCode, type ScanCatalog, sortInvoices, tripName } from '../src/index.ts';

const point = (id: string, change: Partial<CatalogPoint> = {}): CatalogPoint => ({
  ...{ id, customerId: `khach-${id}`, isDefault: true, name: id, phone: '', address: '', region: '', photo: null },
  ...{ link: null, location: null, version: 1, ...change },
});
const invoice = (code: string, change: Partial<CatalogInvoice> = {}): CatalogInvoice => ({
  ...{ id: code, code, status: 'waiting', date: '2027-01-02', pointId: 'a', trip: null, deliverOn: null, failed: null, postponed: 0, ...change },
});
const catalog = (points: CatalogPoint[], invoices: CatalogInvoice[] = []): ScanCatalog => ({ points, invoices });

describe('readScannedCode', () => {
  it.each([
    ['00020101021138570010A00000072701270006970436', { kind: 'payment' }],
    [' https://maps.app.goo.gl/AbC ', { kind: 'link', link: 'https://maps.app.goo.gl/AbC' }],
    ['https://www.google.com/maps?q=20.8,105.3', { kind: 'link', link: 'https://www.google.com/maps?q=20.8,105.3' }],
    ['geo:20.8,105.3', { kind: 'coordinates', location: { lat: 20.8, lng: 105.3 } }],
    ['20.8, 105.3', { kind: 'coordinates', location: { lat: 20.8, lng: 105.3 } }],
    ['Cổng sau 20.8245,105.3391', { kind: 'coordinates', location: { lat: 20.8245, lng: 105.3391 } }],
    [`20°30'00.0"N 105°15'00.0"E`, { kind: 'coordinates', location: { lat: 20.5, lng: 105.25 } }],
    ['https://example.com/maps', { kind: 'other' }],
    ['HD000542', { kind: 'other' }],
  ])('%s', (text, expected) => expect(readScannedCode(text)).toEqual(expected));
});

it('recognizes a link however it was written, and every customer who shares it', () => {
  const book = catalog([
    point('a', { link: 'https://maps.app.goo.gl/AbC?g_st=ic' }),
    point('b', { link: 'http://maps.app.goo.gl/AbC/' }),
    // Short links tell big and small letters apart.
    point('c', { link: 'https://maps.app.goo.gl/abc' }),
    point('d'),
  ]);
  expect(findByLink(book, 'https://maps.app.goo.gl/AbC').map((match) => match.point.id)).toEqual(['a', 'b']);
});

it('finds places within a few steps, nearest first', () => {
  const at = (lat: number) => ({ location: { lat, lng: 105.3 } });
  const book = catalog([point('xa', at(20.801)), point('gần', at(20.8003)), point('đúng', at(20.80001)), point('chưa có')]);
  const found = findNear(book, { lat: 20.8, lng: 105.3 });
  expect(found.map((match) => match.point.id)).toEqual(['đúng', 'gần']);
  expect(found[1]!.awayM).toBe(33);
});

it('sorts the invoices of a place by where they are', () => {
  const trip = { id: 'chuyen', name: 'A', holder: 'Dũng', status: 'draft' as const, canTake: true };
  const invoices = [
    invoice('HD1', { date: '2026-12-30' }),
    invoice('HD2'),
    invoice('HD3', { status: 'in_trip', trip }),
    invoice('HD4', { status: 'in_trip', trip: { ...trip, id: 'khac' } }),
    invoice('HD5', { status: 'delivered' }),
    invoice('HD6', { pointId: 'b' }),
    invoice('HD7', { pointId: 'a-khac', date: '2026-12-01' }),
  ];
  const own = point('a');
  const other = point('a-khac', { customerId: own.customerId, isDefault: false });
  const codes = (list: CatalogInvoice[]) => list.map(({ code }) => code);
  const { waiting, inThisTrip, elsewhere, closed } = sortInvoices(catalog([own, other], invoices), own, 'chuyen');
  expect([waiting, inThisTrip, elsewhere, closed].map(codes)).toEqual([['HD2', 'HD1', 'HD7'], ['HD3'], ['HD4'], ['HD5']]);
  expect(codes(sortInvoices(catalog([own, other], invoices), other, 'chuyen').waiting)).toEqual(['HD7']);
});

it('names a trip after its day and regions', () => {
  const today = '2027-01-02';
  expect(tripName('2027-01-03', [], today)).toBe('Trả hàng 03/01');
  expect(tripName('2027-01-03', ['Tân Lạc'], today)).toBe('Trả hàng 03/01 - Tân Lạc');
  expect(tripName('2027-01-03', ['A', 'B', 'C'], today)).toBe('Trả hàng 03/01 - A, B và C');
});

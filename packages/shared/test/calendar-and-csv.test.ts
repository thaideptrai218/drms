import { describe, expect, it } from 'vitest';
import { type CalendarDay, MissingColumnsError, plannedOn, readCsv, readInvoiceTable, usageLevel, weekdayOf, writeCsv } from '../src/index.ts';

describe('plannedOn', () => {
  // 2027-01-04 is a Monday.
  const regions = [
    { id: 'tan-lac', weekdays: [1, 4] },
    { id: 'lac-son', weekdays: [2] },
  ];
  const day = (kind: CalendarDay['kind'], regionId: string | null, date = '2027-01-04'): CalendarDay => ({ id: 'x', date, regionId, kind, note: '' });

  it('follows the weekday', () => {
    expect([weekdayOf('2027-01-03'), weekdayOf('2027-01-04')]).toEqual([7, 1]);
    expect(plannedOn('2027-01-04', regions, [])).toEqual({ closed: null, regionIds: ['tan-lac'] });
  });
  it('lets one day differ', () => {
    expect(plannedOn('2027-01-04', regions, [day('off', null)])).toEqual({ closed: { note: '' }, regionIds: [] });
    expect(plannedOn('2027-01-04', regions, [day('off', 'tan-lac'), day('extra', 'lac-son')]).regionIds).toEqual(['lac-son']);
    // A region named for the day goes although the warehouse is closed for the others.
    expect(plannedOn('2027-01-04', regions, [day('off', null), day('extra', 'lac-son')]).regionIds).toEqual(['lac-son']);
    expect(plannedOn('2027-01-04', regions, [day('off', null, '2027-01-11')]).regionIds).toEqual(['tan-lac']);
  });
});

it('warns at half, four fifths and almost all of the allowance', () => {
  const level = (requests: number, cap = 1_000) => usageLevel({ requests, cap });
  expect([level(499), level(500), level(799), level(800), level(950), level(999), level(1_000), level(0, 0)]).toEqual([0, 50, 50, 80, 95, 95, 100, 100]);
});

describe('csv', () => {
  it('reads what it writes, and never lets a cell become a formula', () => {
    const rows = [['Tên', 'Ghi chú'], ['Cửa hàng "Bút, Vở"', 'dòng 1\ndòng 2'], ['=1+1', '@x']];
    const text = writeCsv(rows);
    expect(text.startsWith('\uFEFF')).toBe(true);
    expect(readCsv(text)).toEqual([...rows.slice(0, 2), ["'=1+1", "'@x"]]);
    expect(writeCsv([[-5, '-5']])).toBe("\uFEFF-5,'-5\r\n");
  });
  it.each([',', ';', '\t'])('finds the separator %j', (mark) => {
    expect(readCsv(`"a, b; c"${mark}b\n0900000001${mark}\n\n`)).toEqual([['a, b; c', 'b'], ['0900000001', ''], ['']]);
  });
});

describe('a file with other column names', () => {
  const table = [
    ['Số phiếu', 'Ngày', 'Mã KH', 'Khách', 'SĐT', 'Nơi giao'],
    ['HD1', '2027-01-02', 'KH1', 'Cửa hàng 1', '0900000001', 'Số 1'],
  ];
  const mapping = { code: 'Số phiếu', date: 'ngày', customerCode: 'Mã KH', name: 'Khách', phone: 'SĐT', address: 'Nơi giao', status: null };

  it('asks a person which column is which', () => {
    try {
      readInvoiceTable(table);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(MissingColumnsError);
      const { headers, fields } = error as MissingColumnsError;
      expect(headers).toEqual(table[0]);
      expect(fields.filter(({ need }) => need !== 'optional').map(({ key, need }) => `${key} ${need}`)).toEqual([
        ...['code always', 'date always', 'status answer', 'customerCode always', 'name always', 'phone answer', 'address answer'],
      ]);
    }
  });
  it('reads it by the answer', () => {
    expect(readInvoiceTable(table, mapping)).toMatchObject([{ row: 2, code: 'HD1', date: '2027-01-02', status: '', customerCode: 'KH1', phone: '0900000001' }]);
    expect(() => readInvoiceTable(table, { ...mapping, code: null })).toThrow(MissingColumnsError);
  });
});

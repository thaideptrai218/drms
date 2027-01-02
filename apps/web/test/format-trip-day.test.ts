import { expect, it } from 'vitest';
import { formatTripDay } from '../lib/format-trip-day';

it('names the two nearest days, also across a new year', () => {
  expect(formatTripDay('2026-12-31', '2026-12-31')).toBe('Hôm nay');
  expect(formatTripDay('2027-01-01', '2026-12-31')).toBe('Ngày mai');
  expect(formatTripDay('2027-01-05', '2027-01-02')).toBe('05/01');
});

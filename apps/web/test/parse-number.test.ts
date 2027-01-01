import { expect, it } from 'vitest';
import { parseDecimal, parseMoney, showDecimal, showMoney } from '../lib/parse-number.ts';

it('reads measurements with a comma or a point', () => {
  expect(parseDecimal('9,5')).toBe(9.5);
  expect(parseDecimal(' 9.5 ')).toBe(9.5);
  expect(parseDecimal('')).toBeNull();
  for (const bad of ['abc', '9,5,1', '-3']) expect(parseDecimal(bad)).toBeNaN();
});

it('never mistakes twenty thousand for twenty', () => {
  for (const text of ['20.000', '20,000', '20000', '20 000']) expect(parseMoney(text)).toBe(20_000);
  expect(parseMoney('1.250.000')).toBe(1_250_000);
  expect(parseMoney('2.649,35')).toBeNaN();
});

it('shows a saved number in a form it can read back', () => {
  for (const value of [null, 9.5, 1_234.5, 20_000]) expect(parseDecimal(showDecimal(value))).toBe(value);
  for (const value of [null, 900, 20_000, 1_250_000]) expect(parseMoney(showMoney(value))).toBe(value);
});

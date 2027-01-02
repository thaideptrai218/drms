import { expect, it } from 'vitest';
import { checkCoordinates, normalizeName, parseCoordinates, splitCoordinates, usernameSchema } from '../src/index.ts';

it.each([
  ['20.8245, 105.3391', { lat: 20.8245, lng: 105.3391 }],
  ['(20.8245,105.3391)', { lat: 20.8245, lng: 105.3391 }],
  [' -8.5  115.2 ', { lat: -8.5, lng: 115.2 }],
  ['105.3391, 20.8245', { lat: 105.3391, lng: 20.8245 }],
  [`20°30'00.0"N 105°15'00.0"E`, { lat: 20.5, lng: 105.25 }],
  ['20°30′00″N, 105°15′00″E', { lat: 20.5, lng: 105.25 }],
  ['20.8245', null],
  ['https://maps.app.goo.gl/abc', null],
  ['200, 300', null],
  ['20,8245, 105,3391', null],
])('reads %s', (text, expected) => expect(parseCoordinates(text)).toEqual(expected));

it.each([
  ['20.812345,105.312345', { lat: 20.812345, lng: 105.312345 }, ''],
  ['Cổng sau 20.8245, 105.3391. Gọi trước', { lat: 20.8245, lng: 105.3391 }, 'Cổng sau . Gọi trước'],
  ["Nhà ngói 20°30'00.0\"N 105°15'00.0\"E", { lat: 20.5, lng: 105.25 }, 'Nhà ngói'],
  ['20.8245,105.3391 cũ 20.9000,105.4000', { lat: 20.8245, lng: 105.3391 }, 'cũ 20.9000,105.4000'],
  // Prices, phone numbers, a swapped pair, another country and the address of a page are not places.
  ['Nợ 20.500 105.000', null, 'Nợ 20.500 105.000'],
  ['0900.000.001, 0900.000.002', null, '0900.000.001, 0900.000.002'],
  ['Chỗ 105.3391, 20.8245', null, 'Chỗ 105.3391, 20.8245'],
  ['105.3391, 20.8245', null, '105.3391, 20.8245'],
  ['Ở 48.8500, 102.3500', null, 'Ở 48.8500, 102.3500'],
  ['https://example.com/@20.8245,105.3391,17z', null, 'https://example.com/@20.8245,105.3391,17z'],
  ['', null, ''],
])('finds the place in %s', (text, location, rest) => expect(splitCoordinates(text)).toEqual({ location, text: rest }));

it('spots a swapped pair and a place outside Vietnam', () => {
  expect(checkCoordinates({ lat: 20.8, lng: 105.3 })).toBe('ok');
  expect(checkCoordinates({ lat: 105.3, lng: 20.8 })).toBe('swapped');
  expect(checkCoordinates({ lat: 48.85, lng: 2.35 })).toBe('outside-vietnam');
});

it('treats spellings of one name as equal', () => {
  const key = normalizeName('Hòa Bình');
  for (const text of ['Hoà Bình', 'HOA  BINH', ' hòa bình ', 'Hòa Bình'.normalize('NFD')]) {
    expect(normalizeName(text)).toBe(key);
  }
  expect(normalizeName('Đà Bắc')).toBe('da bac');
  expect(normalizeName('Tân Lạc')).not.toBe(normalizeName('Lạc Sơn'));
});

it('accepts usernames people can type on a phone', () => {
  expect(usernameSchema.parse(' Dung.NV ')).toBe('dung.nv');
  for (const bad of ['ab', 'dũng', 'a b c', 'a'.repeat(31)]) expect(usernameSchema.safeParse(bad).success).toBe(false);
});

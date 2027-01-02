import { expect, it } from 'vitest';
import { formatPlace } from '../lib/format-place.ts';

it('names the region once', () => {
  expect(formatPlace('Xã Tây Phong', 'Cao Phong')).toBe('Xã Tây Phong, Cao Phong');
  expect(formatPlace('Khu 3, thị trấn Cao Phong', 'Cao Phong')).toBe('Khu 3, thị trấn Cao Phong');
  expect(formatPlace('', 'Cao Phong')).toBe('Cao Phong');
  expect(formatPlace('Xã Tây Phong', '')).toBe('Xã Tây Phong');
});

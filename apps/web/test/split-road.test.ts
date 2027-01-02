import { expect, it } from 'vitest';
import { splitRoad } from '../lib/split-road';

const road = [0, 1, 2].map((i) => ({ lat: 20 + i / 100, lng: 105 }));

it('cuts the road next to the driver', () => {
  const { driven, ahead } = splitRoad(road, { lat: 20.015, lng: 105.0002 });
  expect(driven).toHaveLength(3);
  expect(ahead).toHaveLength(2);
  expect(driven.at(-1)).toEqual(ahead[0]);
  expect(ahead[0]!.lat).toBeCloseTo(20.015);
});
it('leaves the road whole without a position, or with one on another road', () => {
  expect(splitRoad(road, null)).toEqual({ driven: [], ahead: road });
  expect(splitRoad(road, { lat: 20.01, lng: 105.01 })).toEqual({ driven: [], ahead: road });
  expect(splitRoad([], { lat: 20, lng: 105 }).ahead).toEqual([]);
});

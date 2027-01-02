import { describe, expect, it } from 'vitest';
import { decodeLine, encodeLine, extraMinutes, FAR_MINUTES, guessKm, moveStop, sketchOrder } from '../src/route-plan.ts';

const depot = { lat: 20.8, lng: 105.3 };
const east = (n: number) => ({ lat: 20.8, lng: 105.3 + n / 100 });

describe('sketchOrder', () => {
  it('visits every point once and does not zigzag', () => {
    const points = [3, 1, 5, 2, 4].map(east);
    expect(sketchOrder(depot, points, east(6))).toEqual([1, 3, 0, 4, 2]);
  });
  it('is never longer than the order it was given', () => {
    const points = Array.from({ length: 30 }, (_, i) => ({ lat: 20.5 + ((i * 37) % 30) / 50, lng: 105 + ((i * 17) % 30) / 50 }));
    const order = sketchOrder(depot, points, depot);
    expect([...order].sort((a, b) => a - b)).toEqual(points.map((_, i) => i));
    expect(guessKm([depot, ...order.map((i) => points[i]!), depot])).toBeLessThan(guessKm([depot, ...points, depot]));
  });
  it('accepts no points', () => expect(sketchOrder(depot, [], depot)).toEqual([]));
});

it('points out the one stop that is far from the others', () => {
  const extra = extraMinutes(depot, [east(1), { lat: 21.2, lng: 105.3 }, east(2)]);
  expect(extra.map((minutes) => minutes > FAR_MINUTES)).toEqual([false, true, false]);
});

it('moves a stop without losing any', () => {
  expect(moveStop(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  expect(moveStop(['a', 'b', 'c', 'd'], 0, 3)).toEqual(['b', 'c', 'd', 'a']);
});

it('reads and writes the compact line format', () => {
  const line = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
  expect(encodeLine(decodeLine(line))).toBe(line);
  expect(decodeLine(line)).toEqual([
    { lat: 38.5, lng: -120.2 },
    { lat: 40.7, lng: -120.95 },
    { lat: 43.252, lng: -126.453 },
  ]);
});

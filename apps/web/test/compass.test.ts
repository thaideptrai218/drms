import { afterEach, describe, expect, it, vi } from 'vitest';
import { headingOf, watchHeading } from '../lib/compass';

describe('headingOf', () => {
  it('follows the top of a phone that lies flat', () => {
    expect(headingOf(0, 0, 0)).toBe(0);
    expect(headingOf(90, 10, 0)).toBe(270);
    expect(headingOf(270, 0, 5)).toBe(90);
  });
  it('follows the back of a phone that stands in a holder', () => {
    expect(headingOf(0, 90, 0)).toBeCloseTo(0);
    expect(headingOf(90, 80, 0)).toBeCloseTo(270);
    expect(headingOf(270, 90, 0)).toBeCloseTo(90);
  });
});

describe('watchHeading', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('uses the north of an iPhone and ignores a phone that does not know north', () => {
    const page = Object.assign(new EventTarget(), { screen: {} });
    vi.stubGlobal('window', page);
    const seen: number[] = [];
    const stop = watchHeading((degrees) => seen.push(degrees));
    const turn = (angles: object) => page.dispatchEvent(Object.assign(new Event('deviceorientation'), angles));
    turn({ webkitCompassHeading: 42, absolute: false, alpha: 10 });
    turn({ absolute: false, alpha: 10, beta: 0, gamma: 0 });
    turn({ absolute: true, alpha: 10, beta: 0, gamma: 0 });
    stop();
    turn({ webkitCompassHeading: 1 });
    expect(seen).toEqual([42, 350]);
  });
});

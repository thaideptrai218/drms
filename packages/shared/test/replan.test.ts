import { describe, expect, it } from 'vitest';
import { awayFromLeg, chooseToLeave, deliveryEventSchema, guessReturn, officeResultSchema, sketchFrom } from '../src/index.ts';

const depot = { lat: 20.8, lng: 105.3 };
const stop = (id: string, lat: number, lng = 105.3) => ({ id, location: { lat, lng } });
const near = [stop('a', 20.79), stop('b', 20.78), stop('c', 20.77)];
const far = stop('far', 20.2);

describe('chooseToLeave', () => {
  it('leaves nothing when there is time', () => {
    expect(chooseToLeave(depot, near, depot, 600).leave).toEqual([]);
  });
  it('leaves the stop that costs the most first', () => {
    const { stay, leave } = chooseToLeave(depot, [...near, far], depot, 60);
    expect(leave).toEqual([far]);
    expect(stay).toEqual(near);
    expect(guessReturn(depot, stay, depot).minutes).toBeLessThanOrEqual(60);
  });
  it('leaves everything when nothing fits, and more when the roads are slow', () => {
    expect(chooseToLeave({ lat: 20.1, lng: 105.3 }, near, depot, 5).stay).toEqual([]);
    expect(chooseToLeave(depot, near, depot, 30, 3).leave.length).toBeGreaterThan(chooseToLeave(depot, near, depot, 30).leave.length);
  });
});

it('sketches an order from where the driver is, with the first stop kept when asked', () => {
  const from = { lat: 20.5, lng: 105.3 };
  expect(sketchFrom(from, near, depot).map(({ id }) => id)).toEqual(['c', 'b', 'a']);
  expect(sketchFrom(from, near, depot, true)[0]!.id).toBe('a');
  expect(sketchFrom(from, [], depot)).toEqual([]);
});

it('measures how far somebody is from the way between two stops', () => {
  const [from, to] = [{ lat: 20.7, lng: 105.3 }, { lat: 20.8, lng: 105.3 }];
  expect(awayFromLeg({ lat: 20.75, lng: 105.3 }, from, to)).toBeLessThan(1);
  expect(awayFromLeg({ lat: 20.75, lng: 105.4 }, from, to)).toBeGreaterThan(10_000);
  expect(awayFromLeg({ lat: 20.6, lng: 105.3 }, from, to)).toBeGreaterThan(11_000);
  expect(awayFromLeg(from, from, from)).toBe(0);
});

it('wants a day but no reason for a postponed invoice, and only the driver may postpone', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const event = { id, invoiceId: id, outcome: 'postponed', reason: null, date: '2027-01-04', replaces: null, at: '2027-01-03T03:00:00.000Z', gps: null, gpsProblem: null };
  const fits = (change: object) => deliveryEventSchema.safeParse({ ...event, ...change }).success;
  expect(fits({ moveTo: id })).toBe(true);
  expect(fits({ date: null })).toBe(false);
  expect(fits({ reason: 'absent' })).toBe(false);
  expect(fits({ outcome: 'delivered', date: null, moveTo: id })).toBe(false);
  expect(officeResultSchema.safeParse({ invoiceId: id, outcome: 'postponed', reason: null, date: '2027-01-04', why: 'x' }).success).toBe(false);
});

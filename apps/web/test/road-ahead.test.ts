import { describe, expect, it } from 'vitest';
import type { DriverStop, DriverTrip } from '@drms/shared';
import { roadAhead, roadsAlong } from '../lib/offline/driver-view';

const at = (lat: number) => ({ lat, lng: 105 });
const stop = (lat: number) => ({ pointId: `p${lat}`, location: at(lat), invoices: [{ id: `i${lat}`, code: '', note: '' }] }) as unknown as DriverStop;
const trip = { depot: { name: 'Kho', location: at(20) } } as DriverTrip;
const [A, B, C] = [stop(21), stop(22), stop(23)] as const;
const view = (remaining: DriverStop[], roads: Record<string, string>, finished: DriverStop[] = [], current = remaining[0]) => ({
  ...{ remaining, roads, finished, trip, current },
  results: Object.fromEntries(finished.map(({ invoices }, i) => [invoices[0]!.id, { eventId: '', outcome: 'delivered' as const, reason: null, date: null, at: `2027-01-0${i + 1}` }])),
});
const whole = roadsAlong([at(20), at(21), at(22), at(23), at(20)], ['a', 'b', 'c', 'home']);

describe('roadAhead', () => {
  it('asks for the whole way once and then knows it', () => {
    expect(roadAhead(view([A, B, C], {})).missing).toEqual({ path: [20, 21, 22, 23, 20].map(at), from: at(20), order: ['p21', 'p22', 'p23'], home: true });
    expect(roadAhead(view([A, B, C], whole))).toEqual({ now: 'a', later: ['b', 'c', 'home'], missing: null });
  });
  it('drops the roads that were driven', () => {
    expect(roadAhead(view([B, C], whole, [A]))).toEqual({ now: 'b', later: ['c', 'home'], missing: null });
  });
  it('asks only for the piece that another order changed', () => {
    const { now, later, missing } = roadAhead(view([B, A, C], whole));
    expect([now, later]).toEqual([undefined, ['home']]);
    expect(missing).toMatchObject({ from: at(20), order: ['p22', 'p21', 'p23'], home: false });
    expect(roadAhead(view([A, B], whole)).missing).toMatchObject({ from: at(22), order: [], home: true });
  });
  it('goes to the stop in hand first, whatever the order says', () => {
    expect(roadAhead(view([A, B, C], whole, [], C)).missing).toMatchObject({ from: at(20), order: ['p23', 'p21', 'p22'], home: true });
  });
});

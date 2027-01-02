import 'fake-indexeddb/auto';
import type { DeliveryEvent, DriverTrip, Outcome, Results } from '@drms/shared';
import { applyEvent } from '@drms/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiCallError } from '../lib/api-client';
import { addEvents, forgetTrip, keepPhoto, keepTrip, readDevice, readPhoto, setNudge, setOrder } from '../lib/offline/device';
import { nudgeAfter, orderWith, viewOf } from '../lib/offline/driver-view';
import { type SyncApi, syncDevice } from '../lib/offline/sync';

const TRIP = crypto.randomUUID();
let me: string;
const stop = (code: string) => ({
  ...{ pointId: `p-${code}`, customerId: `c-${code}`, name: code, phone: '', address: '', region: '', photo: null, note: '' },
  ...{ location: { lat: 20.8, lng: 105.3 }, invoices: [{ id: code, code, note: '' }] },
});
const trip = (change: Partial<DriverTrip> = {}): DriverTrip => ({
  ...{ id: TRIP, name: 'Chuyến A', date: '2027-01-03', status: 'running', version: 1, routeNo: 1, placed: [], results: {}, ahead: [] },
  ...{ depot: { name: 'Kho', location: { lat: 20.8, lng: 105.3 } }, stops: ['A', 'B', 'C'].map(stop), ...change },
});
const event = (invoiceId: string, outcome: Outcome = 'delivered', change: Partial<DeliveryEvent> = {}): DeliveryEvent => ({
  ...{ id: crypto.randomUUID(), invoiceId, outcome, reason: outcome === 'delivered' ? null : 'absent', date: null, replaces: null },
  ...{ at: new Date().toISOString(), gps: null, gpsProblem: 'denied', ...change },
});

/** A server behind a network that can fail before or after it did its work. */
function server() {
  const state = { known: new Map<string, DeliveryEvent>(), results: {} as Results, routeNo: 1, order: ['p-A', 'p-B', 'p-C'], signedIn: me, status: 'running' as DriverTrip['status'] };
  const net = { on: true, loseAnswers: false, fail: undefined as ApiCallError | undefined, during: undefined as (() => Promise<void>) | undefined, loseTrip: false };
  const through = <T>(work: () => T) => {
    if (!net.on) throw new ApiCallError('OFFLINE', '');
    const answer = work();
    if (net.loseAnswers) throw new ApiCallError('OFFLINE', '');
    return answer;
  };
  const api: SyncApi = {
    me: async () => through(() => state.signedIn),
    send: async (_, sent) =>
      through(() => {
        if (net.fail && sent.invoiceId === 'A') throw net.fail;
        if (state.known.has(sent.id)) return 'applied';
        state.known.set(sent.id, sent);
        const { verdict, result } = applyEvent(state.results[sent.invoiceId], sent);
        if (result) state.results[sent.invoiceId] = result;
        return verdict;
      }),
    reorder: async (_, { routeNo, order }) => {
      await net.during?.();
      return through(() => {
        if (routeNo !== state.routeNo) throw new ApiCallError('VERSION_CONFLICT', '');
        Object.assign(state, { order, routeNo: routeNo + 1 });
        return state.routeNo;
      });
    },
    trip: async () => {
      if (net.loseTrip) throw new ApiCallError('OFFLINE', '');
      return through(() => trip({ status: state.status, routeNo: state.routeNo, results: { ...state.results }, stops: state.order.map((id) => stop(id.slice(2))) }));
    },
  };
  return { state, net, sync: () => syncDevice(me, api, () => undefined) };
}
const view = async () => viewOf(await readDevice(me))!;
const left = async () => (await view()).remaining.map(({ name }) => name);

beforeEach(async () => {
  me = crypto.randomUUID();
  await keepTrip(me, trip());
});
afterEach(() => vi.restoreAllMocks());

it('shows a result at once and sends it exactly once, even when the answer got lost', async () => {
  const s = server();
  s.net.on = false;
  await addEvents(me, TRIP, [event('A')]);
  expect(await s.sync()).toBe('later');
  expect(await left()).toEqual(['B', 'C']);
  expect((await view()).waiting).toBe(1);

  Object.assign(s.net, { on: true, loseAnswers: true });
  expect(await s.sync()).toBe('later');
  s.net.loseAnswers = false;
  expect(await s.sync()).toBe('done');
  expect(await s.sync()).toBe('done');
  expect(s.state.known.size).toBe(1);
  expect(await view()).toMatchObject({ waiting: 0, count: { delivered: 1, open: 2 } });
});

it('says so when the phone is full, and then shows nothing as delivered', async () => {
  vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  await expect(addEvents(me, TRIP, [event('A')])).rejects.toThrow('full');
  expect(await left()).toEqual(['A', 'B', 'C']);
});

it('writes all results of one stop or none', async () => {
  const add = IDBObjectStore.prototype.add;
  let calls = 0;
  vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (this: IDBObjectStore, value: unknown) {
    if ((calls += 1) === 2) throw new DOMException('full', 'QuotaExceededError');
    return add.call(this, value);
  });
  await expect(addEvents(me, TRIP, [event('A'), event('B')])).rejects.toThrow('full');
  expect((await readDevice(me)).events).toEqual([]);
});

describe('when the server does not simply agree', () => {
  it('keeps a contradiction on the list and shows what the server has', async () => {
    const s = server();
    const other = event('A', 'failed');
    s.state.results.A = applyEvent(undefined, other).result!;
    await addEvents(me, TRIP, [event('A')]);
    expect(await s.sync()).toBe('done');
    expect((await readDevice(me)).events).toMatchObject([{ state: 'review' }]);
    expect((await view()).results.A).toMatchObject({ outcome: 'failed' });
  });
  it('goes on with the others when one is refused for good', async () => {
    const s = server();
    s.net.fail = new ApiCallError('NOT_FOUND', 'Không còn hóa đơn này.');
    await addEvents(me, TRIP, [event('A')]);
    await addEvents(me, TRIP, [event('B')]);
    expect(await s.sync()).toBe('done');
    expect((await readDevice(me)).events).toMatchObject([{ state: 'refused', message: 'Không còn hóa đơn này.' }]);
    expect(s.state.known.size).toBe(1);
  });
  it('tries again after a server error, without holding up other invoices', async () => {
    const s = server();
    s.net.fail = new ApiCallError('INTERNAL', '');
    await addEvents(me, TRIP, [event('A')]);
    await addEvents(me, TRIP, [event('B')]);
    expect(await s.sync()).toBe('later');
    expect((await view()).waiting).toBe(1);
    s.net.fail = undefined;
    expect(await s.sync()).toBe('done');
    expect(s.state.known.size).toBe(2);
  });
  it('sends nothing under the name of somebody else', async () => {
    const s = server();
    s.state.signedIn = 'khac';
    await addEvents(me, TRIP, [event('A')]);
    expect(await s.sync()).toBe('signed-out');
    expect(s.state.known.size).toBe(0);
    expect((await view()).waiting).toBe(1);
  });
});

it('changes the order without a network, and asks when another phone did too', async () => {
  const s = server();
  s.net.on = false;
  await addEvents(me, TRIP, [event('B', 'retry_end')]);
  expect(await left()).toEqual(['A', 'C', 'B']);
  await setOrder(me, orderWith(await view(), ['p-B', 'p-C', 'p-A']));
  expect(await left()).toEqual(['B', 'C', 'A']);
  s.net.on = true;
  expect(await s.sync()).toBe('done');
  expect(s.state.order).toEqual(['p-B', 'p-C', 'p-A']);

  s.state.routeNo = 7;
  await setOrder(me, orderWith(await view(), ['p-A', 'p-B', 'p-C']));
  await s.sync();
  expect(await view()).toMatchObject({ clash: true });
  expect(await left()).toEqual(['A', 'B', 'C']);
});

describe('asking whether to work out the way again', () => {
  const after = async (...events: DeliveryEvent[]) => nudgeAfter(await view(), events);
  it('never asks somebody who follows the order', async () => {
    for (const code of ['A', 'B', 'C']) {
      expect(await after(event(code, 'delivered', { gps: { lat: 20.8, lng: 105.3, accuracyM: 10 } }))).toBeNull();
      await addEvents(me, TRIP, [event(code)]);
    }
  });
  it('asks after another order, a stop to try again, a stop left out, or a detour', async () => {
    expect(await after(event('B'))).toBe('order');
    expect(await after(event('A', 'retry_end'))).toBe('again');
    expect(await after(event('A', 'postponed', { reason: null, date: '2027-01-04' }))).toBe('left');
    const far = { lat: 20.9, lng: 105.3 };
    expect(await after(event('A', 'delivered', { gps: { ...far, accuracyM: 10 } }))).toBe('away');
    expect(await after(event('A', 'delivered', { gps: { ...far, accuracyM: 900 } }))).toBeNull();
    expect(await after(event('A', 'pending', { reason: null }))).toBeNull();
  });
  it('asks when the trip grew, until it is answered', async () => {
    await keepTrip(me, trip({ stops: ['A', 'B', 'C', 'D'].map(stop) }));
    expect((await view()).nudge).toBe('added');
    expect(await after(event('A'))).toBe('added');
    await setNudge(me, null);
    await keepTrip(me, trip({ stops: ['A', 'B', 'C', 'D'].map(stop) }));
    expect((await view()).nudge).toBeNull();
  });
});

it('postpones stops and keeps the new order without a network, and sends both later', async () => {
  const s = server();
  s.net.on = false;
  const order = orderWith(await view(), ['p-B', 'p-C', 'p-A']);
  await addEvents(me, TRIP, [event('B', 'postponed', { reason: null, date: '2027-01-04' })], { order, nudge: 'sketch' });
  expect(await left()).toEqual(['C', 'A']);
  expect(await view()).toMatchObject({ nudge: 'sketch', count: { open: 2, back: 1 } });
  s.net.on = true;
  expect(await s.sync()).toBe('done');
  expect(s.state.order).toEqual(['p-B', 'p-C', 'p-A']);
  expect(s.state.results.B).toMatchObject({ outcome: 'postponed', date: '2027-01-04' });
  expect(await left()).toEqual(['C', 'A']);
});

it('keeps an order that was changed again while the one before was being sent', async () => {
  const s = server();
  const first = orderWith(await view(), ['p-B', 'p-C', 'p-A']);
  const undone = orderWith(await view(), ['p-A', 'p-B', 'p-C']);
  await setOrder(me, first);
  s.net.during = () => setOrder(me, undone);
  expect(await s.sync()).toBe('later');
  expect(await left()).toEqual(['A', 'B', 'C']);
  s.net.during = undefined;
  expect(await s.sync()).toBe('done');
  expect(s.state.order).toEqual(['p-A', 'p-B', 'p-C']);
});

it('keeps an order the server took just before the network was gone', async () => {
  const s = server();
  s.net.loseTrip = true;
  await setOrder(me, orderWith(await view(), ['p-C', 'p-B', 'p-A']));
  expect(await s.sync()).toBe('later');
  expect((await readDevice(me)).held).toMatchObject({ order: null, trip: { routeNo: 2 } });
  expect(await left()).toEqual(['C', 'B', 'A']);
});

it('forgets the trip when it is over or the person leaves, but never an unsent result', async () => {
  await keepPhoto(me, 'c-A', '1', 'image/jpeg', new ArrayBuffer(4));
  await keepPhoto('khac', 'c-A', '1', 'image/jpeg', new ArrayBuffer(4));
  await addEvents(me, TRIP, [event('A')]);
  await forgetTrip(me);
  expect(await readDevice(me)).toMatchObject({ held: null, events: [{ state: 'waiting' }] });
  expect(await readPhoto(me, 'c-A', '1')).toBeUndefined();
  expect(await readPhoto('khac', 'c-A', '1')).toBeDefined();
  const s = server();
  await s.sync();
  expect(s.state.known.size).toBe(1);

  await keepTrip(me, trip());
  s.state.status = 'done';
  expect(await s.sync()).toBe('over');
  expect((await readDevice(me)).held).toBeNull();
});

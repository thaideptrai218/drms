import { applyEvent, type DeliveryEvent, type DriverTrip, type RecordedVerdict } from '@drms/shared';
import { inOrder } from './driver-view';
import { ask, type DeviceEvent, type DeviceTrip, type Driver, inTransaction, type Nudge, type PendingOrder } from './db';

export interface Device {
  held: DeviceTrip | null;
  events: DeviceEvent[];
}

const eventsOf = (store: IDBObjectStore, userId: string) => ask<DeviceEvent[]>(store.index('userId').getAll(userId));

export const readDevice = (userId: string): Promise<Device> =>
  inTransaction(['trips', 'events'], 'readonly', async (store) => ({
    held: (await ask<DeviceTrip | undefined>(store('trips').get(userId))) ?? null,
    events: await eventsOf(store('events'), userId),
  }));

/** Who was signed in last, so that the trip opens without asking the server. */
export const readDriver = () => inTransaction(['meta'], 'readonly', (store) => ask<Driver | undefined>(store('meta').get('driver')));
export const rememberDriver = ({ id, name }: Driver) => inTransaction(['meta'], 'readwrite', (store) => ask(store('meta').put({ id, name }, 'driver')));

/** Takes in what the server knows. What only this phone knows stays. */
export const keepTrip = (userId: string, trip: DriverTrip) =>
  inTransaction(['trips'], 'readwrite', async (store) => {
    const old = await ask<DeviceTrip | undefined>(store('trips').get(userId));
    const same = old?.trip.id === trip.id;
    const grown = same && old.trip.status === 'running' && trip.stops.length > old.trip.stops.length;
    const held: DeviceTrip = { userId, trip, order: same ? old.order : null, focus: same ? old.focus : null, nudge: grown ? 'added' : same ? old.nudge : null, roads: same ? old.roads : {} };
    await ask(store('trips').put(held));
  });

async function changeTrip(store: IDBObjectStore, userId: string, change: (held: DeviceTrip) => DeviceTrip) {
  const held = await ask<DeviceTrip | undefined>(store.get(userId));
  if (held) await ask(store.put(change(held)));
}

/** What is left out stays as it is. */
type Next = Partial<Pick<DeviceTrip, 'order' | 'nudge'>>;

/** Writes results and what the screen shows next in one go. */
export const addEvents = (userId: string, tripId: string, events: readonly DeliveryEvent[], next: Next = {}) =>
  inTransaction(['trips', 'events'], 'readwrite', async (store) => {
    for (const event of events) await ask(store('events').add({ userId, tripId, event, state: 'waiting', message: null }));
    await changeTrip(store('trips'), userId, (held) => ({ ...held, ...next, focus: null }));
  });

export const setFocus = (userId: string, focus: DeviceTrip['focus']) =>
  inTransaction(['trips'], 'readwrite', (store) => changeTrip(store('trips'), userId, (held) => ({ ...held, focus })));

export const setOrder = (userId: string, order: PendingOrder | null, nudge?: Nudge | null) =>
  inTransaction(['trips'], 'readwrite', (store) => changeTrip(store('trips'), userId, (held) => ({ ...held, order, ...(nudge !== undefined && { nudge }) })));

const isSame = (a: PendingOrder | null, b: PendingOrder) => JSON.stringify(a) === JSON.stringify(b);

/** The server has this order, so it is part of the trip now. One that was made while it was being sent still has to go. */
export const settleOrder = (userId: string, sent: PendingOrder, routeNo: number) =>
  inTransaction(['trips'], 'readwrite', (store) =>
    changeTrip(store('trips'), userId, ({ trip, ...held }) => ({
      ...held,
      trip: { ...trip, routeNo, placed: sent.placed, stops: inOrder(trip.stops, sent.order) },
      order: isSame(held.order, sent) ? null : held.order,
    })),
  );

/** Another phone was first. Asks about the newest order, whichever that is. */
export const disputeOrder = (userId: string) =>
  inTransaction(['trips'], 'readwrite', (store) => changeTrip(store('trips'), userId, (held) => ({ ...held, order: held.order && { ...held.order, clash: true } })));

export const setNudge = (userId: string, nudge: Nudge | null) =>
  inTransaction(['trips'], 'readwrite', (store) => changeTrip(store('trips'), userId, (held) => ({ ...held, nudge })));

export const addRoads = (userId: string, tripId: string, roads: Record<string, string>) =>
  inTransaction(['trips'], 'readwrite', (store) =>
    changeTrip(store('trips'), userId, (held) => (held.trip.id === tripId ? { ...held, roads: { ...held.roads, ...roads } } : held)),
  );

/** The server has this event. What needs an admin stays listed until the trip is over. */
export const settleEvent = (sent: DeviceEvent, verdict: RecordedVerdict) =>
  inTransaction(['trips', 'events'], 'readwrite', async (store) => {
    const review = verdict === 'conflict' || verdict === 'late';
    if (review) await ask(store('events').put({ ...sent, state: 'review' }));
    else await ask(store('events').delete(sent.seq));
    if (verdict !== 'applied') return;
    await changeTrip(store('trips'), sent.userId, (held) => {
      if (held.trip.id !== sent.tripId) return held;
      const { results } = held.trip;
      const { result } = applyEvent(results[sent.event.invoiceId], sent.event);
      return result ? { ...held, trip: { ...held.trip, results: { ...results, [sent.event.invoiceId]: result } } } : held;
    });
  });

export const refuseEvent = (sent: DeviceEvent, message: string) =>
  inTransaction(['events'], 'readwrite', (store) => ask(store('events').put({ ...sent, state: 'refused', message })));

/** Names, addresses and photos leave the phone. Results the server does not have never do. */
export const forgetTrip = (userId: string) =>
  inTransaction(['trips', 'events', 'photos'], 'readwrite', async (store) => {
    await ask(store('trips').delete(userId));
    await ask(store('photos').delete(photosOf(userId)));
    for (const { seq, state } of await eventsOf(store('events'), userId)) if (state === 'review') await ask(store('events').delete(seq));
  });

export const signOutDriver = async (userId: string) => {
  await forgetTrip(userId);
  await inTransaction(['meta'], 'readwrite', (store) => ask(store('meta').delete('driver')));
};

/** Kept per person, because phones are shared. */
const photosOf = (userId: string) => IDBKeyRange.bound([userId], [userId, []]);
const photoKey = (userId: string, customerId: string, photo: string) => [userId, customerId, photo];

export const readPhoto = (userId: string, customerId: string, photo: string) =>
  inTransaction(['photos'], 'readonly', (store) => ask<{ type: string; bytes: ArrayBuffer } | undefined>(store('photos').get(photoKey(userId, customerId, photo))));

/** As plain bytes: some iPhones lose a Blob that is stored as it is. */
export const keepPhoto = (userId: string, customerId: string, photo: string, type: string, bytes: ArrayBuffer) =>
  inTransaction(['photos'], 'readwrite', (store) => ask(store('photos').put({ type, bytes }, photoKey(userId, customerId, photo))));

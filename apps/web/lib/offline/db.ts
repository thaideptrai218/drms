import type { DeliveryEvent, DriverTrip } from '@drms/shared';

/**
 * What a driver needs without a network. Unlike `local-store.ts` nothing here fails silently: a
 * result that could not be written must never look saved. Adding a store or field means a new
 * version in `onupgradeneeded` that keeps the events already there.
 */
const NAME = 'drms-driver';
const VERSION = 1;

/** An order changed on the phone, until the server has it. */
export interface PendingOrder {
  order: string[];
  placed: string[];
  source: 'google' | 'manual';
  /** Another phone changed the order too, so the person has to choose. */
  clash: boolean;
}

/** Why working out the rest of the way again is worth a question, which is asked once. */
export type Nudge = 'first' | 'order' | 'added' | 'again' | 'away' | 'left' | 'sketch';

export interface DeviceTrip {
  userId: string;
  trip: DriverTrip;
  order: PendingOrder | null;
  /** The stop on screen, when it is not simply the next one or when the driver has arrived. */
  focus: { pointId: string; arrived: boolean } | null;
  /** Missing in trips that were saved by an older version of the app. */
  nudge?: Nudge | null;
  /** Roads that were asked for, by `legKey`, so that each is paid for once and is there without a network. Missing in older trips. */
  roads?: Record<string, string>;
}

export interface DeviceEvent {
  /** Order in which they were made. */
  seq: number;
  userId: string;
  tripId: string;
  event: DeliveryEvent;
  /** `review`: the server has it and an admin decides. `refused`: the server will never take it. */
  state: 'waiting' | 'review' | 'refused';
  message: string | null;
}

export interface Driver {
  id: string;
  name: string;
}

type Store = 'meta' | 'trips' | 'events' | 'photos';
let opened: Promise<IDBDatabase> | undefined;

function open() {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('meta');
      db.createObjectStore('trips', { keyPath: 'userId' });
      db.createObjectStore('events', { keyPath: 'seq', autoIncrement: true }).createIndex('userId', 'userId');
      db.createObjectStore('photos');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      db.onclose = () => (opened = undefined);
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
  opened.catch(() => (opened = undefined));
  return opened;
}

async function begin(stores: Store[], mode: IDBTransactionMode) {
  for (let again = true; ; again = false) {
    const db = await open();
    try {
      return db.transaction(stores, mode, { durability: 'strict' });
    } catch (error) {
      // iPhones close the database while the page sleeps. Nothing was written yet, so open it again.
      opened = undefined;
      if (!again) throw error;
    }
  }
}

export const ask = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** All of `work` is written, or none of it and this throws. `work` may only wait for `ask`. */
export async function inTransaction<T>(stores: Store[], mode: IDBTransactionMode, work: (store: (name: Store) => IDBObjectStore) => Promise<T>): Promise<T> {
  const transaction = await begin(stores, mode);
  const written = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('The browser did not save this'));
  });
  written.catch(() => undefined);
  let result: T;
  try {
    result = await work((name) => transaction.objectStore(name));
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // It had already ended.
    }
    throw error;
  }
  await written;
  return result;
}

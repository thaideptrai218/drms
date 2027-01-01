/**
 * Small key-value store in IndexedDB, for what has to survive a lost network or a closed page.
 * A browser that refuses storage only loses that ability, so every failure is silent.
 */
const NAME = 'drms';
const STORE = 'values';

let opened: Promise<IDBDatabase> | undefined;

function open() {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opened;
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const transaction = (await open()).transaction(STORE, mode);
    const request = work(transaction.objectStore(STORE));
    return await new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
  } catch {
    // Opened again next time: iPhones close the database while the page sleeps.
    opened = undefined;
    return undefined;
  }
}

export const readLocal = <T>(key: string) => run<T>('readonly', (store) => store.get(key));
export const writeLocal = (key: string, value: unknown) => run('readwrite', (store) => store.put(value, key));
export const removeLocal = (key: string) => run('readwrite', (store) => store.delete(key));

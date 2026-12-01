import { createCounter, transition } from './counter.ts';
import type { CounterAction, CounterState, Transition } from './counter.ts';

export const databaseName = 'fernandanauata.stitchcounter';
const databaseVersion = 1;
const storeName = 'counters';
const counterId = 'local-counter';

function readState(saved: CounterState | undefined): CounterState {
  if (saved === undefined) return createCounter('local-project', counterId, 24);
  if (saved.version !== 1) throw new Error('Unsupported counter version');
  return saved;
}

export function openCounterStorage(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(databaseName, databaseVersion);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: 'counterId' });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

export function loadCounter(db: IDBDatabase): Promise<CounterState> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName).objectStore(storeName).get(counterId);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      try {
        resolve(readState(request.result));
      } catch (error) {
        reject(error);
      }
    };
  });
}

export function saveCounterAction(db: IDBDatabase, action: CounterAction): Promise<Transition | undefined> {
  return new Promise((resolve, reject) => {
    // IndexedDB runs overlapping readwrite transactions in creation order.
    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = store.get(counterId);
    let result: Transition | undefined;
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error ?? new Error('Counter save aborted'));
    request.onsuccess = () => {
      try {
        const previous = readState(request.result);
        const next = transition(previous, action);
        if (next.state !== previous) {
          store.put(next.state);
          result = next;
        }
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
  });
}

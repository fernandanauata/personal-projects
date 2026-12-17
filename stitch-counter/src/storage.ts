import { createCounter, transition } from './counter.ts';
import type { CounterAction, CounterSettings } from './counter.ts';
import { normalizePreferences, upgradeProject, validateBackup, validProject } from './backup.ts';
import type { Backup, Preferences, Project } from './backup.ts';

export const databaseName = 'fernandanauata.stitchcounter';
const databaseVersion = 3;
const storeName = 'counters';
const preferencesStore = 'preferences';
const preferencesId = 'app';
const legacyCounterId = 'local-counter';
const wakePreferenceKey = 'fernandanauata.stitchcounter.keepScreenAwake';

function legacyWakePreference() {
  try {
    return globalThis.localStorage?.getItem(wakePreferenceKey) !== 'off';
  } catch {
    return true;
  }
}

export function openCounterStorage(factory: IDBFactory = indexedDB, onVersionChange?: () => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(databaseName, databaseVersion);
    request.onupgradeneeded = ({ oldVersion }) => {
      const db = request.result;
      const transaction = request.transaction!;
      const counters = oldVersion === 0
        ? db.createObjectStore(storeName, { keyPath: 'counterId' })
        : transaction.objectStore(storeName);
      // Any record that cannot be upgraded aborts the whole upgrade, so the old data stays as it was.
      const upgrade = (record: unknown): boolean => {
        const project = upgradeProject(record);
        if (!project) {
          transaction.abort();
          return false;
        }
        counters.put(project);
        return true;
      };
      if (oldVersion === 1) {
        const legacy = counters.get(legacyCounterId);
        legacy.onsuccess = () => {
          if (legacy.result !== undefined) upgrade({ ...legacy.result, name: 'My project', notes: '', archived: false });
        };
      } else if (oldVersion === 2) {
        const cursor = counters.openCursor();
        cursor.onsuccess = () => {
          const entry = cursor.result;
          if (!entry) return;
          // After an abort the cursor is unusable, so stop instead of calling continue.
          if (upgrade(entry.value)) entry.continue();
        };
      }
      if (oldVersion < 2) {
        db.createObjectStore(preferencesStore).put({
          sound: false,
          keepScreenAwake: legacyWakePreference(),
        }, preferencesId);
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        onVersionChange?.();
      };
      resolve(db);
    };
  });
}

let openWrites = 0;
let idle: (() => void)[] = [];

function settleWrite() {
  openWrites -= 1;
  if (openWrites > 0) return;
  const waiting = idle;
  idle = [];
  waiting.forEach((resolve) => resolve());
}

/** Resolves once no write transaction is still open. */
export function whenWritesSettle(): Promise<void> {
  return openWrites === 0 ? Promise.resolve() : new Promise((resolve) => idle.push(resolve));
}

function transact<T>(
  db: IDBDatabase, stores: string[], mode: IDBTransactionMode,
  work: (transaction: IDBTransaction, result: (value: T) => void) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(stores, mode);
    let result: T;
    const writing = mode === 'readwrite';
    if (writing) openWrites += 1;
    // Settle after resolving so a waiting reload runs behind the caller's own handling.
    transaction.oncomplete = () => {
      resolve(result);
      if (writing) queueMicrotask(settleWrite);
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('Database transaction aborted'));
      if (writing) queueMicrotask(settleWrite);
    };
    try {
      work(transaction, (value) => { result = value; });
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

export function loadBackup(db: IDBDatabase): Promise<Backup> {
  return transact(db, [storeName, preferencesStore], 'readonly', (transaction, result) => {
    const projects = transaction.objectStore(storeName).getAll();
    const preferences = transaction.objectStore(preferencesStore).get(preferencesId);
    preferences.onsuccess = () => {
      // Data saved before C5 has no resume fields, so they are filled in here.
      const normalized = normalizePreferences(preferences.result);
      if (!normalized) return transaction.abort();
      result({ version: 2, projects: projects.result, preferences: normalized });
    };
  });
}

export async function replaceBackup(db: IDBDatabase, input: unknown): Promise<Backup> {
  const backup = validateBackup(input);
  return transact(db, [storeName, preferencesStore], 'readwrite', (transaction, result) => {
    const store = transaction.objectStore(storeName);
    store.clear();
    for (const project of backup.projects) store.put(project);
    transaction.objectStore(preferencesStore).put(backup.preferences, preferencesId);
    result(backup);
  });
}

/** Saves several preferences in one transaction. */
export function savePreferences(db: IDBDatabase, changes: Partial<Preferences>) {
  return transact<Preferences>(db, [preferencesStore], 'readwrite', (transaction, result) => {
    const store = transaction.objectStore(preferencesStore);
    const request = store.get(preferencesId);
    request.onsuccess = () => {
      const preferences = normalizePreferences({ ...request.result, ...changes });
      if (!preferences) return transaction.abort();
      store.put(preferences, preferencesId);
      result(preferences);
    };
  });
}

export function savePreference<K extends keyof Preferences>(db: IDBDatabase, key: K, value: Preferences[K]) {
  return savePreferences(db, { [key]: value });
}

export function createProject(db: IDBDatabase, name: string, startingRound = 1) {
  return transact<Project>(db, [storeName], 'readwrite', (transaction, result) => {
    const project = {
      ...createCounter(crypto.randomUUID(), crypto.randomUUID(), 24, startingRound), name: name.trim(), notes: '', archived: false,
    };
    if (!validProject(project)) return transaction.abort();
    transaction.objectStore(storeName).add(project);
    result(project);
  });
}

type ProjectAction =
  | CounterAction
  | { type: 'rename'; name: string }
  | { type: 'duplicate' }
  | { type: 'archive'; archived: boolean }
  | { type: 'delete' }
  | { type: 'setup'; name: string; notes: string; settings: CounterSettings };

interface ProjectResult {
  project: Project;
  completedRound: number | null;
  deleted?: boolean;
}

export function saveProjectAction(db: IDBDatabase, id: string, action: ProjectAction) {
  return transact<ProjectResult>(db, [storeName], 'readwrite', (transaction, result) => {
    const store = transaction.objectStore(storeName);
    const request = store.get(id);
    request.onsuccess = () => {
      const previous: Project | undefined = request.result;
      if (!previous) return transaction.abort();
      let project = previous;
      let completedRound: number | null = null;
      switch (action.type) {
        case 'delete':
          store.delete(id);
          result({ project, completedRound, deleted: true });
          return;
        case 'duplicate':
          project = {
            ...previous, projectId: crypto.randomUUID(), counterId: crypto.randomUUID(),
            name: previous.name + ' copy', archived: false,
          };
          store.add(project);
          result({ project, completedRound });
          return;
        case 'archive':
          project = { ...previous, archived: action.archived };
          break;
        case 'rename':
          project = { ...previous, name: action.name.trim() };
          break;
        case 'setup':
          project = { ...previous, name: action.name.trim(), notes: action.notes, settings: action.settings };
          break;
        default: {
          const next = transition(previous, action);
          project = next.state as Project;
          completedRound = next.completedRound;
        }
      }
      if (!validProject(project)) return transaction.abort();
      if (project !== previous) store.put(project);
      result({ project, completedRound });
    };
  });
}

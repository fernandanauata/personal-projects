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

export interface RawData {
  format: 'crochet-counter-raw-data';
  /** 0 when there is no saved data. */
  databaseVersion: number;
  exportedAt: string;
  /** Every record of every store, exactly as saved, with its key. */
  stores: Record<string, { key: IDBValidKey; value: unknown }[]>;
}

/**
 * Reads every store as saved, without upgrading or checking anything. This is the way out when the
 * saved data cannot be opened, for example after an upgrade was stopped to keep the data safe.
 * It never creates a database.
 */
export function readRawData(factory: IDBFactory = indexedDB): Promise<RawData> {
  return new Promise((resolve, reject) => {
    const data: RawData = { format: 'crochet-counter-raw-data', databaseVersion: 0, exportedAt: new Date().toISOString(), stores: {} };
    let missing = false;
    // Opening without a version keeps the saved version. A missing database is not created.
    const request = factory.open(databaseName);
    request.onupgradeneeded = () => {
      missing = true;
      request.transaction!.abort();
    };
    request.onerror = () => (missing ? resolve(data) : reject(request.error));
    request.onsuccess = () => {
      const db = request.result;
      data.databaseVersion = db.version;
      const names = [...db.objectStoreNames];
      if (!names.length) {
        db.close();
        resolve(data);
        return;
      }
      const transaction = db.transaction(names, 'readonly');
      for (const name of names) {
        const store = transaction.objectStore(name);
        const keys = store.getAllKeys();
        const values = store.getAll();
        values.onsuccess = () => {
          data.stores[name] = values.result.map((value, index) => ({ key: keys.result[index], value }));
        };
      }
      transaction.oncomplete = () => {
        db.close();
        resolve(data);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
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

/**
 * Adds recovered projects in one transaction. It only adds: a project whose ID is already saved makes
 * the whole add fail, so nothing is replaced and nothing is half added.
 */
export function addProjects(db: IDBDatabase, projects: readonly Project[]) {
  return transact<Project[]>(db, [storeName], 'readwrite', (transaction, result) => {
    if (!projects.every((project) => validProject(project, true))) return transaction.abort();
    const store = transaction.objectStore(storeName);
    for (const project of projects) store.add(project);
    result([...projects]);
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
      // A new pattern from Setup gets the full check. Counting keeps the light one, so it is never refused.
      if (!validProject(project, action.type === 'setup')) return transaction.abort();
      if (project !== previous) store.put(project);
      result({ project, completedRound });
    };
  });
}

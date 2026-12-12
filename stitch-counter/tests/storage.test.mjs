import assert from 'node:assert/strict';
import test from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import {
  createProject, databaseName, loadBackup, openCounterStorage, replaceBackup, savePreference, saveProjectAction, whenWritesSettle,
} from '../src/storage.ts';
import { createCounter, transition } from '../src/counter.ts';

const loadCounter = async (db) => (await loadBackup(db)).projects[0];
const saveCounterAction = async (db, id, action) => {
  const result = await saveProjectAction(db, id, action);
  return { state: result.project };
};

test('restores count, settings, and Undo after reopening the database', async () => {
  const factory = new IDBFactory();
  const db = await openCounterStorage(factory);
  const { counterId } = await createProject(db, 'Test project');
  assert.deepEqual((await loadCounter(db)).position, { round: 1, count: 0 });

  await saveCounterAction(db, counterId, { type: 'setDefaultTarget', target: 2 });
  await saveCounterAction(db, counterId, { type: 'setAutoAdvance', enabled: true });
  await saveCounterAction(db, counterId, { type: 'add' });
  const advanced = await saveCounterAction(db, counterId, { type: 'add' });
  assert.deepEqual(advanced.state.position, { round: 2, count: 0 });
  db.close();

  const reopened = await openCounterStorage(factory);
  assert.deepEqual(await loadCounter(reopened), advanced.state);
  const undone = await saveCounterAction(reopened, counterId, { type: 'undo' });
  assert.deepEqual(undone.state.position, { round: 1, count: 1 });
  assert.deepEqual(await loadCounter(reopened), undone.state);
  reopened.close();
});

test('commits rapid actions in the order they were submitted', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const { counterId } = await createProject(db, 'Rapid taps');
  const actions = ['add', 'add', 'nextRound', 'add', 'undo', 'add'];
  const results = await Promise.all(actions.map((type) => saveCounterAction(db, counterId, { type })));
  assert.deepEqual(results.map(({ state }) => [state.position.round, state.position.count]), [
    [1, 1], [1, 2], [2, 0], [2, 1], [2, 0], [2, 1],
  ]);
  assert.deepEqual(await loadCounter(db), results.at(-1).state);
  db.close();
});

test('an aborted save leaves the last committed state and allows the next action', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const { counterId } = await createProject(db, 'Save rollback');
  const saved = await saveCounterAction(db, counterId, { type: 'add' });
  const transaction = db.transaction.bind(db);
  db.transaction = (...args) => {
    const pending = transaction(...args);
    const objectStore = pending.objectStore.bind(pending);
    pending.objectStore = (name) => {
      const store = objectStore(name);
      const put = store.put.bind(store);
      store.put = (state) => {
        const request = put(state);
        request.addEventListener('success', () => pending.abort());
        return request;
      };
      return store;
    };
    return pending;
  };

  await assert.rejects(saveCounterAction(db, counterId, { type: 'nextRound' }), /aborted/);
  db.transaction = transaction;
  assert.deepEqual(await loadCounter(db), saved.state);
  const next = await saveCounterAction(db, counterId, { type: 'add' });
  assert.deepEqual(next.state.position, { round: 1, count: 2 });
  db.close();
});

test('upgrades a version one counter and preserves its exact data and wake preference', async () => {
  const factory = new IDBFactory();
  let legacy = createCounter('local-project', 'local-counter', 2);
  for (const action of [
    { type: 'setAutoAdvance', enabled: true }, { type: 'add' }, { type: 'add' }, { type: 'add' },
  ]) legacy = transition(legacy, action).state;

  await new Promise((resolve, reject) => {
    const request = factory.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('counters', { keyPath: 'counterId' }).add(legacy);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
  });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => key === 'fernandanauata.stitchcounter.keepScreenAwake' ? 'off' : null },
  });
  try {
    const db = await openCounterStorage(factory);
    const { projects, preferences } = await loadBackup(db);
    assert.deepEqual(projects, [{ ...legacy, name: 'My project', notes: '', archived: false }]);
    assert.deepEqual(preferences, { sound: false, keepScreenAwake: false });
    const { project } = await saveProjectAction(db, legacy.counterId, { type: 'undo' });
    assert.deepEqual(project.position, legacy.history.at(-1));
    db.close();
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('sets up, duplicates, archives, restores and deletes independent projects', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const original = await createProject(db, 'Hat');
  const id = original.counterId;
  await saveProjectAction(db, id, { type: 'add' });
  await saveProjectAction(db, id, { type: 'rename', name: 'Wool hat' });
  const { project: renamed } = await saveProjectAction(db, id, {
    type: 'setup', name: 'Wool hat', notes: 'Use blue yarn',
    settings: { defaultTarget: 5, roundTargets: { 1: 2 }, autoAdvance: true },
  });
  assert.equal(renamed.name, 'Wool hat');
  assert.deepEqual(renamed.position, { round: 1, count: 1 });
  const { project: copy } = await saveProjectAction(db, id, { type: 'duplicate' });
  assert.notEqual(copy.projectId, original.projectId);
  assert.notEqual(copy.counterId, id);
  assert.equal(copy.name, 'Wool hat copy');
  assert.deepEqual(copy.history, renamed.history);
  assert.equal(copy.notes, renamed.notes);
  const advanced = await saveProjectAction(db, id, { type: 'add' });
  assert.equal(advanced.completedRound, 1);
  assert.deepEqual(advanced.project.position, { round: 2, count: 0 });
  await saveProjectAction(db, id, { type: 'archive', archived: true });
  assert.equal((await loadBackup(db)).projects.find(({ counterId }) => counterId === id).archived, true);
  await saveProjectAction(db, id, { type: 'archive', archived: false });
  assert.equal((await loadBackup(db)).projects.find(({ counterId }) => counterId === id).archived, false);
  await saveProjectAction(db, id, { type: 'delete' });
  assert.deepEqual((await loadBackup(db)).projects, [copy]);
  db.close();
});

test('round trips all data and rejects invalid backups without changing it', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const { counterId } = await createProject(db, 'Hat');
  await saveProjectAction(db, counterId, { type: 'add' });
  await saveProjectAction(db, counterId, { type: 'archive', archived: true });
  await savePreference(db, 'sound', true);
  await savePreference(db, 'keepScreenAwake', false);
  const backup = await loadBackup(db);
  await createProject(db, 'Replacement');
  await savePreference(db, 'sound', false);
  await replaceBackup(db, JSON.parse(JSON.stringify(backup)));
  assert.deepEqual(await loadBackup(db), backup);
  const [project] = backup.projects;
  for (const projects of [
    [project, project],
    [project, { ...project, counterId: 'different' }],
    [project, { ...project, projectId: 'different' }],
    [{ ...project, history: [{ round: 0, count: 0 }] }],
    [{ ...project, settings: { ...project.settings, roundTargets: { '01': 9 } } }],
    [{ ...project, position: { round: 1, count: -1 } }],
  ]) {
    await assert.rejects(replaceBackup(db, { ...backup, projects }));
    assert.deepEqual(await loadBackup(db), backup);
  }
  await assert.rejects(replaceBackup(db, { ...backup, version: 2 }));
  await assert.rejects(replaceBackup(db, { ...backup, preferences: { sound: 'yes', keepScreenAwake: true } }));
  assert.deepEqual(await loadBackup(db), backup);

  const transaction = db.transaction.bind(db);
  db.transaction = (...args) => {
    const pending = transaction(...args);
    pending.objectStore('preferences').get('app').onsuccess = () => pending.abort();
    return pending;
  };
  await assert.rejects(replaceBackup(db, { ...backup, projects: [], preferences: { sound: false, keepScreenAwake: true } }), /aborted/);
  db.transaction = transaction;
  assert.deepEqual(await loadBackup(db), backup);
  db.close();
});

test('starts at a chosen round and persists instructions and repeat Undo', async () => {
  const factory = new IDBFactory();
  let db = await openCounterStorage(factory);
  const project = await createProject(db, 'Shaping', 25);
  const { counterId } = project;
  const instruction = 'Work 11 single crochets, then decrease.';
  const settings = {
    ...project.settings,
    roundTargets: { 25: 72 },
    roundGuides: { 25: { instruction, repeats: 6 } },
    autoAdvance: true,
  };
  await saveProjectAction(db, counterId, { type: 'setup', name: project.name, notes: '', settings });
  await saveProjectAction(db, counterId, { type: 'add' });
  for (let repeat = 1; repeat <= 6; repeat++) {
    const result = await saveProjectAction(db, counterId, { type: 'completeRepeat', round: 25 });
    assert.equal(result.completedRound, repeat === 6 ? 25 : null);
    assert.deepEqual(result.project.position, repeat === 6
      ? { round: 26, count: 0 }
      : { round: 25, count: repeat * 12 });
  }
  await saveProjectAction(db, counterId, { type: 'completeRepeat', round: 25 });
  db.close();

  db = await openCounterStorage(factory);
  const saved = await loadCounter(db);
  assert.deepEqual(saved.position, { round: 26, count: 0 });
  assert.deepEqual(saved.settings.roundGuides, settings.roundGuides);
  const backup = JSON.parse(JSON.stringify(await loadBackup(db)));
  await replaceBackup(db, backup);
  backup.projects[0].settings.roundGuides[25].repeats = 5;
  await assert.rejects(replaceBackup(db, backup), /Invalid/);
  const undone = await saveProjectAction(db, counterId, { type: 'undo' });
  assert.deepEqual(undone.project.position, { round: 25, count: 60 });
  db.close();
});

test('waits for open writes before an update reload and reports a newer database version', async () => {
  const factory = new IDBFactory();
  let stale = false;
  const db = await openCounterStorage(factory, () => { stale = true; });
  const { counterId } = await createProject(db, 'Update project');
  await whenWritesSettle();

  const order = [];
  const write = saveProjectAction(db, counterId, { type: 'add' }).then(() => order.push('saved'));
  await whenWritesSettle().then(() => order.push('settled'));
  await write;
  assert.deepEqual(order, ['saved', 'settled']);

  const newer = await new Promise((resolve, reject) => {
    const request = factory.open(databaseName, 99);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  assert.equal(stale, true);
  newer.close();
});

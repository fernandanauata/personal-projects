import assert from 'node:assert/strict';
import test from 'node:test';
import synthetic from './v1-backup.json' with { type: 'json' };
import { IDBFactory } from 'fake-indexeddb';
import {
  createProject, databaseName, loadBackup, openCounterStorage, readRawData, replaceBackup, savePreference, saveProjectAction, whenWritesSettle,
} from '../src/storage.ts';
import { createCounter, transition } from '../src/counter.ts';
import { validateBackup } from '../src/backup.ts';
import { parsePattern } from '../src/pattern.ts';

const legacyKeys = (state, roundTargets = {}, roundGuides) => ({
  ...state,
  version: 1,
  settings: {
    defaultTarget: state.settings.defaultTarget,
    autoAdvance: state.settings.autoAdvance,
    roundTargets,
    ...(roundGuides ? { roundGuides } : {}),
  },
});

const seed = (factory, version, stores) => new Promise((resolve, reject) => {
  const request = factory.open(databaseName, version);
  request.onupgradeneeded = () => {
    const db = request.result;
    db.createObjectStore('counters', { keyPath: 'counterId' });
    if (version >= 2) db.createObjectStore('preferences').put({ sound: true, keepScreenAwake: false }, 'app');
    for (const record of stores) request.transaction.objectStore('counters').add(record);
  };
  request.onerror = () => reject(request.error);
  request.onsuccess = () => {
    request.result.close();
    resolve();
  };
});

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

test('rapid taps sent together on the last stitch of a pattern save one stitch and one Undo step', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const project = await createProject(db, 'Last stitch');
  const source = 'R1: 2 sc = 2';
  const settings = { ...project.settings, pattern: { source, rounds: parsePattern(source).rounds } };
  await saveProjectAction(db, project.counterId, { type: 'setup', name: project.name, notes: '', settings });
  await saveProjectAction(db, project.counterId, { type: 'add' });
  const results = await Promise.all([1, 2, 3].map(() => saveProjectAction(db, project.counterId, { type: 'add' })));
  assert.deepEqual(results.map(({ project: { position } }) => position.count), [2, 2, 2]);
  assert.deepEqual(results.map(({ completedRound }) => completedRound), [1, null, null]);
  const saved = await loadCounter(db);
  assert.deepEqual(saved.position, { round: 1, count: 2 });
  assert.deepEqual(saved.history.at(-1), { round: 1, count: 1 });
  const undone = await saveProjectAction(db, project.counterId, { type: 'undo' });
  assert.deepEqual(undone.project.position, { round: 1, count: 1 });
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
  let current = createCounter('local-project', 'local-counter', 2);
  for (const action of [
    { type: 'setAutoAdvance', enabled: true }, { type: 'add' }, { type: 'add' }, { type: 'add' },
  ]) current = transition(current, action).state;
  const legacy = legacyKeys(current);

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
    assert.deepEqual(projects, [{ ...current, name: 'My project', notes: '', archived: false }]);
    assert.deepEqual(preferences, { sound: false, keepScreenAwake: false, lastProject: null, lastPage: 'Counter' });
    const { project } = await saveProjectAction(db, legacy.counterId, { type: 'undo' });
    assert.deepEqual(project.position, legacy.history.at(-1));
    db.close();
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('upgrades a version two project to schema three, keeping position and Undo', async () => {
  const factory = new IDBFactory();
  let current = { ...createCounter('p1', 'c1', 24, 23), name: 'Squig', notes: 'keep', archived: false };
  for (const type of ['add', 'add', 'nextRound', 'add']) current = { ...current, ...transition(current, { type }).state };
  const instruction = 'Work [11 sc], then dec = ok';
  const legacy = legacyKeys(current, { 23: 42, 25: 72, 30: 1500 }, { 25: { instruction, repeats: 6 } });
  await seed(factory, 2, [legacy]);

  const db = await openCounterStorage(factory);
  const { projects, preferences } = await loadBackup(db);
  assert.deepEqual(preferences, { sound: true, keepScreenAwake: false, lastProject: null, lastPage: 'Counter' });
  const [project] = projects;
  assert.equal(project.version, 2);
  assert.deepEqual(project.position, current.position);
  assert.deepEqual(project.history, current.history);
  assert.deepEqual({ name: project.name, notes: project.notes }, { name: 'Squig', notes: 'keep' });
  assert.equal(project.settings.roundTargets, undefined);
  assert.equal(project.settings.roundGuides, undefined);
  // The 1500 stitch round cannot be a pattern line, so it falls back to the default target.
  assert.equal(project.settings.pattern.source, 'R23: 42 st\nR25: (12 st) x6 [Work (11 sc), then dec = ok]');
  assert.deepEqual(project.settings.pattern.rounds.map(({ round, total }) => [round, total]), [[23, 42], [25, 72]]);
  assert.equal(project.settings.pattern.rounds[1].checkboxes.length, 6);
  const { project: undone } = await saveProjectAction(db, project.counterId, { type: 'undo' });
  assert.deepEqual(undone.position, current.history.at(-1));
  db.close();
});

test('an upgrade with a record it cannot migrate aborts and leaves schema two data intact', async () => {
  const factory = new IDBFactory();
  const good = legacyKeys({ ...createCounter('p1', 'c1', 24), name: 'Good', notes: '', archived: false }, { 2: 10 });
  const bad = { ...legacyKeys({ ...createCounter('p2', 'c2', 24), name: 'Bad', notes: '', archived: false }), position: { round: 0, count: 0 } };
  await seed(factory, 2, [good, bad]);

  await assert.rejects(openCounterStorage(factory));
  const raw = await new Promise((resolve, reject) => {
    const request = factory.open(databaseName, 2);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  assert.equal(raw.version, 2);
  const records = await new Promise((resolve) => {
    const request = raw.transaction('counters').objectStore('counters').getAll();
    request.onsuccess = () => resolve(request.result);
  });
  raw.close();
  assert.deepEqual(records.sort((a, b) => a.counterId.localeCompare(b.counterId)), [good, bad]);
});

test('sets up, duplicates, archives, restores and deletes independent projects', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const original = await createProject(db, 'Hat');
  const id = original.counterId;
  await saveProjectAction(db, id, { type: 'add' });
  await saveProjectAction(db, id, { type: 'rename', name: 'Wool hat' });
  const { project: renamed } = await saveProjectAction(db, id, {
    type: 'setup', name: 'Wool hat', notes: 'Use blue yarn',
    settings: { defaultTarget: 5, autoAdvance: true, pattern: { source: 'R1: 2 st\nR2: 3 st', rounds: parsePattern('R1: 2 st\nR2: 3 st').rounds } },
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
    [{ ...project, settings: { ...project.settings, pattern: { source: 'x', rounds: [{ round: 1, total: 5, checkboxes: [{ end: 3 }] }] } } }],
    [{ ...project, settings: { ...project.settings, pattern: { source: 'x', rounds: [{ round: 1, total: 3, checkboxes: [{ end: 3 }] }, { round: 1, total: 3, checkboxes: [{ end: 3 }] }] } } }],
    [{ ...project, version: 1 }],
    [{ ...project, position: { round: 1, count: -1 } }],
  ]) {
    await assert.rejects(replaceBackup(db, { ...backup, projects }));
    assert.deepEqual(await loadBackup(db), backup);
  }
  await assert.rejects(replaceBackup(db, { ...backup, version: 3 }));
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

test('checks groups from a pattern, advances, and keeps Undo across reload', async () => {
  const factory = new IDBFactory();
  let db = await openCounterStorage(factory);
  const project = await createProject(db, 'Shaping', 25);
  const { counterId } = project;
  const source = 'R25: (11 sc, dec) x6 = 72\nR26: (10 sc, dec) x6 = 66';
  const settings = { ...project.settings, pattern: { source, rounds: parsePattern(source).rounds } };
  await saveProjectAction(db, counterId, { type: 'setup', name: project.name, notes: '', settings });
  await saveProjectAction(db, counterId, { type: 'add' });
  for (let group = 0; group < 6; group++) {
    const result = await saveProjectAction(db, counterId, { type: 'checkGroup', round: 25, index: group });
    assert.equal(result.completedRound, group === 5 ? 25 : null);
    assert.deepEqual(result.project.position, group === 5
      ? { round: 26, count: 0 }
      : { round: 25, count: (group + 1) * 12 });
  }
  await saveProjectAction(db, counterId, { type: 'checkGroup', round: 25, index: 6 });
  db.close();

  db = await openCounterStorage(factory);
  const saved = await loadCounter(db);
  assert.deepEqual(saved.position, { round: 26, count: 0 });
  assert.deepEqual(saved.settings.pattern, settings.pattern);
  const backup = JSON.parse(JSON.stringify(await loadBackup(db)));
  await replaceBackup(db, backup);
  const undone = await saveProjectAction(db, counterId, { type: 'undo' });
  assert.deepEqual(undone.project.position, { round: 25, count: 60 });
  db.close();
});

test('editing the pattern never moves the position or Undo history', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const project = await createProject(db, 'Edits', 3);
  const { counterId } = project;
  await saveProjectAction(db, counterId, { type: 'add' });
  const before = await saveProjectAction(db, counterId, { type: 'add' });
  for (const source of ['R3: 2 st', 'R3: 50 st\nR4: 5 st', 'R9: 4 st', '']) {
    const parsed = parsePattern(source);
    const pattern = parsed.rounds.length ? { source, rounds: parsed.rounds } : null;
    const { project: edited } = await saveProjectAction(db, counterId, {
      type: 'setup', name: project.name, notes: '', settings: { ...before.project.settings, pattern },
    });
    assert.deepEqual(edited.position, before.project.position);
    assert.deepEqual(edited.history, before.project.history);
  }
  db.close();
});

test('imports a version one backup as version two and exports version two', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const state = { ...createCounter('old-p', 'old-c', 24, 4), name: 'Old', notes: '', archived: false };
  const old = legacyKeys(state, { 4: 30, 5: 12 }, { 5: { instruction: 'Go', repeats: 3 } });
  const imported = await replaceBackup(db, { version: 1, projects: [old], preferences: { sound: true, keepScreenAwake: true } });
  assert.equal(imported.version, 2);
  const loaded = await loadBackup(db);
  assert.deepEqual(loaded, imported);
  assert.equal(loaded.projects[0].settings.pattern.source, 'R4: 30 st\nR5: (4 st) x3 [Go]');
  assert.deepEqual(loaded.projects[0].position, state.position);
  await assert.rejects(replaceBackup(db, { version: 1, projects: [{ ...old, version: 2 }], preferences: loaded.preferences }));
  assert.deepEqual(await loadBackup(db), loaded);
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

test('the synthetic mid project version one backup migrates by import and by schema upgrade', async () => {
  const expected = [
    'R1: 6 st', 'R2: 12 st', 'R3: 18 st', 'R4: 24 st', 'R5: 30 st', 'R6: 36 st', 'R7: 42 st', 'R8: 48 st', 'R9: 54 st',
    'R10: 60 st', 'R11: 66 st', 'R12: 72 st', 'R13: 78 st', ...Array.from({ length: 11 }, (_, i) => `R${14 + i}: 78 st`),
    'R25: (12 st) x6 [Work 11 sc, then dec]', 'R26: (11 st) x6 [10 sc, dec (marker at back)]', 'R27: 66 st',
    'R28: 60 st [7 sc, dec, (8 sc, dec) x5, 7 sc]', 'R29: 50 st',
  ].join('\n');
  const check = ({ projects }) => {
    const body = projects.find((project) => project.projectId === 'p-body');
    assert.equal(body.version, 2);
    assert.deepEqual(body.position, { round: 25, count: 31 });
    assert.deepEqual(body.history, synthetic.projects[0].history);
    assert.equal(body.history.length, 50);
    assert.equal(body.notes, synthetic.projects[0].notes);
    assert.equal(body.settings.pattern.source, expected);
    assert.equal(body.settings.pattern.rounds.length, 29);
    const swatch = projects.find((project) => project.projectId === 'p-swatch');
    assert.equal(swatch.archived, true);
    assert.equal(swatch.settings.pattern, null);
    assert.deepEqual(swatch.position, { round: 3, count: 4 });
  };

  const imported = await openCounterStorage(new IDBFactory());
  check(await replaceBackup(imported, synthetic));
  check(await loadBackup(imported));
  // Undo walks back over the whole saved history, across the round 24 to 25 boundary.
  let project;
  for (let i = 0; i < 32; i += 1) ({ project } = await saveProjectAction(imported, 'c-body', { type: 'undo' }));
  assert.deepEqual(project.position, { round: 24, count: 78 });
  imported.close();

  const factory = new IDBFactory();
  await seed(factory, 2, synthetic.projects);
  const upgraded = await openCounterStorage(factory);
  check(await loadBackup(upgraded));
  upgraded.close();
});

test('raw data reads every saved record when an upgrade was stopped, and changes nothing', async () => {
  const factory = new IDBFactory();
  const good = legacyKeys({ ...createCounter('p1', 'c1', 24), name: 'Good', notes: '', archived: false }, { 2: 10 });
  const corrupt = { ...good, projectId: 'p2', counterId: 'c2', position: { round: 0, count: -1 }, history: 'no' };
  await seed(factory, 2, [good, corrupt]);
  await assert.rejects(openCounterStorage(factory));
  const raw = await readRawData(factory);
  assert.equal(raw.format, 'crochet-counter-raw-data');
  assert.equal(raw.databaseVersion, 2);
  assert.deepEqual(raw.stores.counters.map(({ key, value }) => [key, value.version]), [['c1', 1], ['c2', 1]]);
  assert.deepEqual(raw.stores.counters[1].value, corrupt);
  assert.deepEqual(raw.stores.preferences, [{ key: 'app', value: { sound: true, keepScreenAwake: false } }]);
  // Reading changed nothing: the upgrade still stops in the same place.
  await assert.rejects(openCounterStorage(factory));
  assert.equal((await readRawData(factory)).databaseVersion, 2);
});

test('raw data with no saved database returns nothing and creates no database', async () => {
  const factory = new IDBFactory();
  const raw = await readRawData(factory);
  assert.deepEqual([raw.databaseVersion, raw.stores], [0, {}]);
  const db = await openCounterStorage(factory);
  assert.equal(db.version, 3);
  assert.equal((await loadBackup(db)).preferences.lastPage, 'Counter');
  db.close();
});

test('imported rounds get the full check, while counting on data already saved keeps working', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const project = await createProject(db, 'Strict');
  const source = 'R1: (sc, inc) x2 = 6\nR2: 6 sc = 6';
  const settings = { ...project.settings, pattern: { source, rounds: parsePattern(source).rounds } };
  await saveProjectAction(db, project.counterId, { type: 'setup', name: project.name, notes: '', settings });
  const backup = JSON.parse(JSON.stringify(await loadBackup(db)));
  assert.equal(validateBackup(backup).projects.length, 1);
  const broken = (change) => {
    const copy = structuredClone(backup);
    change(copy.projects[0].settings.pattern.rounds[0], copy.projects[0].settings.pattern);
    return copy;
  };
  const cases = [
    (round) => { delete round.checkboxes[0].label; },
    (round) => { delete round.source; },
    (round) => { round.checkboxes[0].made = 5; },
    (round) => { round.checkboxes[1].repeatNumber = 3; },
    (round) => { delete round.checkboxes[0].repeatCount; },
    (round) => { round.round = 10000; },
    (_round, pattern) => { pattern.rounds = Array.from({ length: 501 }, (_, index) => ({ ...pattern.rounds[1], round: index + 1 })); },
  ];
  for (const change of cases) assert.throws(() => validateBackup(broken(change)), /Invalid/);

  // A project saved with a round the full check would refuse still counts and undoes.
  const lenient = broken((round) => { delete round.checkboxes[0].label; });
  await replaceBackup(db, backup);
  const write = new Promise((resolve) => {
    const transaction = db.transaction('counters', 'readwrite');
    transaction.objectStore('counters').put(lenient.projects[0]);
    transaction.oncomplete = resolve;
  });
  await write;
  assert.equal((await saveProjectAction(db, project.counterId, { type: 'add' })).project.position.count, 1);
  assert.equal((await saveProjectAction(db, project.counterId, { type: 'undo' })).project.position.count, 0);
  // Setup with the same bad rounds is refused, and the saved data stays.
  const bad = { ...settings, pattern: lenient.projects[0].settings.pattern };
  await assert.rejects(saveProjectAction(db, project.counterId, { type: 'setup', name: 'Strict', notes: '', settings: bad }));
  assert.equal((await loadCounter(db)).settings.pattern.rounds[0].checkboxes[0].label, undefined);
  db.close();
});

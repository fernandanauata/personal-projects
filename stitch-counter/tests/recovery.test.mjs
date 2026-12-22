import assert from 'node:assert/strict';
import test from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import { createCounter, transition } from '../src/counter.ts';
import { parsePattern } from '../src/pattern.ts';
import { isRawData, looksLikeBackup, planRecovery } from '../src/recovery.ts';
import {
  addProjects, createProject, databaseName, loadBackup, openCounterStorage, readRawData, replaceBackup,
} from '../src/storage.ts';
import { validateBackup } from '../src/backup.ts';

const project = (id, name = id, position = { round: 1, count: 0 }) => ({
  ...createCounter(`p-${id}`, `c-${id}`, 24), name, notes: '', archived: false, position,
});
const rawFile = (counters, databaseVersion = 3) => ({
  format: 'crochet-counter-raw-data', databaseVersion, exportedAt: '2026-12-16T10:00:00.000Z',
  stores: { counters: counters.map((value) => ({ key: value?.counterId ?? 'x', value })), preferences: [{ key: 'app', value: { sound: true, keepScreenAwake: true } }] },
});
const ids = () => { let n = 0; return () => `new-${++n}`; };
const summary = (plan) => plan.entries.map(({ name, status }) => [name, status]);

test('a recovery file is told apart from a regular backup', async () => {
  assert.equal(isRawData(rawFile([])), true);
  assert.equal(isRawData({ version: 2, projects: [], preferences: {} }), false);
  assert.equal(looksLikeBackup({ version: 2, projects: [], preferences: {} }), true);
  assert.equal(looksLikeBackup(rawFile([])), false);
  // Import backup refuses the recovery file, so it can never replace anything.
  assert.throws(() => validateBackup(rawFile([project('a')])), /Invalid or unsupported backup/);
  assert.throws(() => planRecovery({ version: 2, projects: [] }, []), /Not a saved data file/);
  assert.throws(() => planRecovery(null, []));
});

test('valid projects are recovered even when another project is corrupted', () => {
  const broken = { ...project('b', 'Broken'), position: { round: 0, count: -1 }, history: 'no' };
  const plan = planRecovery(rawFile([project('a', 'Good', { round: 3, count: 2 }), broken, 'junk', null]), [], ids());
  assert.deepEqual(summary(plan), [['Good', 'new'], ['Broken', 'invalid'], ['Project 3', 'invalid'], ['Project 4', 'invalid']]);
  assert.equal(plan.entries[0].resume, 'R3, stitch 2 of 24');
  assert.equal(plan.entries[1].project, undefined);
  assert.match(plan.entries[1].reason, /missing or damaged/);
});

test('a project already in the app is skipped, and a clash becomes a copy with new IDs', () => {
  const here = project('a', 'Hat', { round: 2, count: 1 });
  const behind = { ...here, position: { round: 1, count: 0 } };
  const plan = planRecovery(rawFile([here, behind, project('c', 'Hat copy', undefined)]), [here], ids());
  assert.deepEqual(summary(plan), [['Hat', 'same'], ['Hat (recovered)', 'copy'], ['Hat copy', 'new']]);
  const copy = plan.entries[1].project;
  assert.deepEqual([copy.projectId, copy.counterId], ['new-1', 'new-2']);
  assert.deepEqual(copy.position, behind.position);
  assert.equal(plan.entries[0].project, undefined);
});

test('a shared project ID alone is a copy, and a repeat inside the file is never merged', () => {
  const a = project('a');
  const sameProjectId = { ...project('b', 'B'), projectId: a.projectId };
  const twice = project('d', 'D');
  const plan = planRecovery(rawFile([sameProjectId, twice, { ...twice, name: 'D edited' }]), [a], ids());
  assert.deepEqual(summary(plan), [['B (recovered)', 'copy'], ['D', 'new'], ['D edited (recovered)', 'copy']]);
  const added = plan.entries.map((entry) => entry.project);
  assert.equal(new Set(added.map(({ counterId }) => counterId)).size, 3);
  assert.equal(new Set(added.map(({ projectId }) => projectId)).size, 3);
});

test('a version 1 saved project is upgraded and keeps its position and Undo', () => {
  const v1 = {
    ...project('a', 'Old'), version: 1, position: { round: 4, count: 3 }, history: [{ round: 4, count: 2 }],
    settings: { defaultTarget: 24, autoAdvance: false, roundTargets: { 4: 12 } },
  };
  const [entry] = planRecovery(rawFile([v1], 2), [], ids()).entries;
  assert.equal(entry.status, 'new');
  assert.equal(entry.project.version, 2);
  assert.deepEqual([entry.project.position, entry.project.history], [v1.position, v1.history]);
  assert.equal(entry.project.settings.pattern.rounds[0].total, 12);
});

test('recovery reads the file from a stopped upgrade and adds projects without touching the rest', async () => {
  const factory = new IDBFactory();
  const stopped = await new Promise((resolve, reject) => {
    const request = factory.open(databaseName, 2);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('counters', { keyPath: 'counterId' });
      request.result.createObjectStore('preferences').put({ sound: true, keepScreenAwake: false }, 'app');
      const good = { ...project('a', 'Saved hat', { round: 2, count: 4 }), version: 1,
        settings: { defaultTarget: 24, autoAdvance: false, roundTargets: {} } };
      const bad = { ...good, projectId: 'p-b', counterId: 'c-b', name: 'Broken', history: 'no' };
      for (const record of [good, bad]) request.transaction.objectStore('counters').add(record);
    };
    request.onsuccess = () => { request.result.close(); resolve(true); };
    request.onerror = () => reject(request.error);
  });
  assert.ok(stopped);
  await assert.rejects(openCounterStorage(factory));
  const raw = JSON.parse(JSON.stringify(await readRawData(factory)));

  // A fresh app elsewhere, with a project and settings of its own.
  const db = await openCounterStorage(new IDBFactory());
  const mine = await createProject(db, 'Mine');
  const before = await loadBackup(db);
  const plan = planRecovery(raw, before.projects);
  assert.deepEqual(summary(plan), [['Saved hat', 'new'], ['Broken', 'invalid']]);
  await addProjects(db, plan.entries.filter((entry) => entry.project).map((entry) => entry.project));
  const after = await loadBackup(db);
  assert.deepEqual(after.preferences, before.preferences);
  assert.deepEqual(after.projects.find(({ counterId }) => counterId === mine.counterId), mine);
  assert.deepEqual(after.projects.map(({ name }) => name).sort(), ['Mine', 'Saved hat']);
  assert.deepEqual(after.projects.find(({ name }) => name === 'Saved hat').position, { round: 2, count: 4 });
  // Adding the same file again finds both already here.
  assert.deepEqual(summary(planRecovery(raw, after.projects)), [['Saved hat', 'same'], ['Broken', 'invalid']]);
  db.close();
});

test('adding never replaces: an existing ID fails the whole add and changes nothing', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const mine = await createProject(db, 'Mine');
  const extra = project('x', 'Extra');
  await assert.rejects(addProjects(db, [extra, { ...project('y', 'Other'), counterId: mine.counterId }]));
  await assert.rejects(addProjects(db, [{ ...extra, position: { round: 0, count: 0 } }]));
  assert.deepEqual((await loadBackup(db)).projects, [mine]);
  await addProjects(db, [extra]);
  assert.equal((await loadBackup(db)).projects.length, 2);
  db.close();
});

test('a recovered project with a pattern keeps its rounds and passes the full check', async () => {
  const source = 'R1: 6 sc\nR2: 12 sc';
  const base = project('a', 'Patterned');
  const withPattern = { ...base, settings: { ...base.settings, pattern: { source, rounds: parsePattern(source).rounds } } };
  const [entry] = planRecovery(rawFile([transition(withPattern, { type: 'add' }).state]), []).entries;
  assert.equal(entry.status, 'new');
  assert.equal(entry.project.settings.pattern.rounds.length, 2);
  const db = await openCounterStorage(new IDBFactory());
  await replaceBackup(db, { version: 2, projects: [], preferences: (await loadBackup(db)).preferences });
  await addProjects(db, [entry.project]);
  assert.equal((await loadBackup(db)).projects[0].history.length, 1);
  db.close();
});

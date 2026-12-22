import assert from 'node:assert/strict';
import test from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import fixtures from './rounds.json' with { type: 'json' };
import { validateBackup } from '../src/backup.ts';
import { createCounter, transition } from '../src/counter.ts';
import { parsePattern } from '../src/pattern.ts';
import { allRoundsDone, extraRound, resolveLaunch, resumeText, roundRows } from '../src/rounds.ts';
import { createProject, loadBackup, openCounterStorage, replaceBackup, savePreferences } from '../src/storage.ts';

const prefs = { sound: false, keepScreenAwake: true, lastProject: null, lastPage: 'Counter' };

function project(text, position, name = 'Hat', id = name) {
  const base = createCounter(id, id, 24);
  const rounds = text ? parsePattern(text).rounds : null;
  return {
    ...base, name, notes: '', archived: false, position,
    settings: { ...base.settings, pattern: rounds && { source: text, rounds } },
  };
}

const text = 'R1: 6 sc = 6\nR2 to R3: 12 sc = 12\nR4: 18 sc = 18';
const statuses = (position) => roundRows(project(text, position)).map(({ round, status }) => `${round}:${status}`);

test('rounds before the position are done, the position is current, later rounds are upcoming', () => {
  assert.deepEqual(statuses({ round: 3, count: 4 }), ['1:done', '2:done', '3:current', '4:upcoming']);
  assert.deepEqual(statuses({ round: 1, count: 0 }), ['1:current', '2:upcoming', '3:upcoming', '4:upcoming']);
});

test('a range gives one row per round, each with its own total and the shared line', () => {
  const rows = roundRows(project(text, { round: 1, count: 0 }));
  assert.deepEqual(rows.map(({ round, total }) => [round, total]), [[1, 6], [2, 12], [3, 12], [4, 18]]);
  assert.equal(rows[1].source, rows[2].source);
});

test('a finished pattern marks every round done, and a position past it leaves none current', () => {
  assert.deepEqual(statuses({ round: 4, count: 18 }), ['1:done', '2:done', '3:done', '4:done']);
  assert.deepEqual(statuses({ round: 4, count: 17 }).at(-1), '4:current');
  assert.deepEqual(statuses({ round: 5, count: 2 }), ['1:done', '2:done', '3:done', '4:done']);
});

test('a gap round with no pattern line has no current row', () => {
  const gap = project('R1: 6 sc = 6\nR3: 12 sc = 12', { round: 2, count: 3 });
  assert.deepEqual(roundRows(gap).map(({ status }) => status), ['done', 'upcoming']);
});

test('a project with no pattern has no rows', () => {
  assert.deepEqual(roundRows(project('', { round: 1, count: 0 })), []);
});

test('status follows the counter through Undo and automatic advance', () => {
  let state = project(text, { round: 1, count: 5 });
  state = transition(state, { type: 'add' }).state;
  assert.deepEqual(state.position, { round: 2, count: 0 });
  assert.equal(roundRows(state)[0].status, 'done');
  state = transition(state, { type: 'undo' }).state;
  assert.equal(roundRows(state)[0].status, 'current');
});

test('resume text names the round, stitch and target, and says when the pattern is complete', () => {
  assert.equal(resumeText(project(text, { round: 3, count: 4 })), 'R3, stitch 4 of 12');
  assert.equal(resumeText(project('', { round: 23, count: 14 })), 'R23, stitch 14 of 24');
  assert.equal(resumeText(project('R23: 42 sc = 42', { round: 23, count: 14 })), 'R23, stitch 14 of 42');
  assert.equal(resumeText(project(text, { round: 4, count: 18 })), 'Pattern complete');
  assert.equal(resumeText(project(text, { round: 5, count: 0 })), 'R5, extra round 1 after the pattern, stitch 0 of 24');
  assert.equal(resumeText(project(text, { round: 7, count: 3 })), 'R7, extra round 3 after the pattern, stitch 3 of 24');
});

test('launch reopens the remembered project and page, and falls back safely', () => {
  const a = project('', { round: 1, count: 0 }, 'A');
  const b = project('', { round: 1, count: 0 }, 'B');
  const old = { ...project('', { round: 1, count: 0 }, 'Old'), archived: true };
  assert.deepEqual(resolveLaunch([a, b], { ...prefs, lastProject: 'B', lastPage: 'Rounds' }), { id: 'B', page: 'Rounds' });
  assert.deepEqual(resolveLaunch([a, b], { ...prefs, lastProject: 'B', lastPage: 'Projects' }), { id: 'B', page: 'Projects' });
  assert.deepEqual(resolveLaunch([a, b], prefs), { id: 'A', page: 'Counter' });
  assert.deepEqual(resolveLaunch([a, b], { ...prefs, lastProject: 'gone', lastPage: 'Setup' }), { id: 'A', page: 'Counter' });
  assert.deepEqual(resolveLaunch([old, b], { ...prefs, lastProject: 'Old', lastPage: 'Rounds' }), { id: 'B', page: 'Counter' });
  assert.deepEqual(resolveLaunch([old], prefs), { page: 'Projects' });
  assert.deepEqual(resolveLaunch([], prefs), { page: 'Projects' });
});

test('resume preferences are saved, exported and restored with a backup', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const { counterId } = await createProject(db, 'Hat');
  await savePreferences(db, { lastProject: counterId, lastPage: 'Rounds' });
  const backup = await loadBackup(db);
  assert.equal(backup.preferences.lastProject, counterId);
  assert.equal(backup.preferences.lastPage, 'Rounds');

  await savePreferences(db, { lastProject: null, lastPage: 'Projects' });
  await replaceBackup(db, JSON.parse(JSON.stringify(backup)));
  assert.deepEqual((await loadBackup(db)).preferences, backup.preferences);
  // Changing another preference keeps them.
  await savePreferences(db, { sound: true });
  const after = (await loadBackup(db)).preferences;
  assert.deepEqual([after.lastProject, after.lastPage], [counterId, 'Rounds']);
  db.close();
});

test('a backup without resume fields still imports, and bad resume fields fall back to their defaults', () => {
  const old = { version: 2, projects: [], preferences: { sound: true, keepScreenAwake: false } };
  const defaults = { sound: true, keepScreenAwake: false, lastProject: null, lastPage: 'Counter' };
  assert.deepEqual(validateBackup(old).preferences, defaults);
  for (const bad of [{ lastPage: 'Settings' }, { lastPage: 'Pieces' }, { lastProject: 5 }, { lastPage: null }, { lastProject: {} }]) {
    assert.deepEqual(validateBackup({ ...old, preferences: { ...old.preferences, ...bad } }).preferences, defaults);
  }
  assert.equal(validateBackup({ ...old, preferences: { ...old.preferences, lastProject: 'gone', lastPage: 'Nowhere' } }).preferences.lastProject, 'gone');
  // Sound and keep awake are still required.
  assert.throws(() => validateBackup({ ...old, preferences: { keepScreenAwake: false } }), /Invalid/);
});

test('saved preferences with a bad resume field still load', async () => {
  const factory = new IDBFactory();
  const db = await openCounterStorage(factory);
  const write = new Promise((resolve) => {
    const transaction = db.transaction('preferences', 'readwrite');
    transaction.objectStore('preferences').put({ sound: true, keepScreenAwake: true, lastProject: 7, lastPage: 'Pieces' }, 'app');
    transaction.oncomplete = resolve;
  });
  await write;
  assert.deepEqual((await loadBackup(db)).preferences, { sound: true, keepScreenAwake: true, lastProject: null, lastPage: 'Counter' });
  db.close();
});

for (const fixture of fixtures.rows) {
  test(`fixture: ${fixture.name}`, () => {
    const saved = project(fixture.pattern, fixture.position);
    assert.deepEqual(roundRows(saved).map(({ round, status }) => `${round}:${status}`), fixture.rows);
    assert.equal(resumeText(saved), fixture.resume);
  });
}

for (const fixture of fixtures.launch) {
  test(`fixture: ${fixture.name}`, () => {
    const projects = fixture.projects.map(({ id, archived }) => ({ ...project(null, { round: 1, count: 0 }, id, id), archived }));
    const preferences = { ...prefs, lastProject: fixture.lastProject, lastPage: fixture.lastPage };
    assert.deepEqual(resolveLaunch(projects, preferences), fixture.expected);
  });
}

test('an extra round after the pattern is numbered apart from the pattern rounds', () => {
  assert.equal(extraRound(project(text, { round: 4, count: 18 })), null);
  assert.equal(extraRound(project(null, { round: 9, count: 0 })), null);
  assert.deepEqual(extraRound(project(text, { round: 6, count: 2 })), { round: 6, number: 2, lastPatternRound: 4, target: 24 });
});

test('All N rounds done counts the rounds in the pattern, not the highest label', () => {
  assert.equal(allRoundsDone(project('R1: 6 sc\nR2: 12 sc\nR4: 18 sc', { round: 4, count: 18 })), 'All 3 rounds done');
  assert.equal(allRoundsDone(project('R5 to R7: 6 sc', { round: 7, count: 6 })), 'All 3 rounds done');
  assert.equal(allRoundsDone(project('R9: 6 sc', { round: 9, count: 6 })), 'All 1 round done');
});

test('a gap in the labels keeps the labels, finishes on the last round and counts extra rounds from it', () => {
  const gap = project('R1: 6 sc\nR2: 12 sc\nR4: 18 sc', { round: 4, count: 18 });
  assert.equal(resumeText(gap), 'Pattern complete');
  assert.deepEqual(roundRows(gap).map(({ round, status }) => `${round}:${status}`), ['1:done', '2:done', '4:done']);
  const past = { ...gap, position: { round: 5, count: 3 } };
  assert.equal(extraRound(past).number, 1);
  assert.equal(extraRound(past).lastPatternRound, 4);
});

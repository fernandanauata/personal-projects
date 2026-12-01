import assert from 'node:assert/strict';
import test from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import { loadCounter, openCounterStorage, saveCounterAction } from '../src/storage.ts';

test('restores count, settings, and Undo after reopening the database', async () => {
  const factory = new IDBFactory();
  const db = await openCounterStorage(factory);
  assert.deepEqual((await loadCounter(db)).position, { round: 1, count: 0 });

  await saveCounterAction(db, { type: 'setDefaultTarget', target: 2 });
  await saveCounterAction(db, { type: 'setAutoAdvance', enabled: true });
  await saveCounterAction(db, { type: 'add' });
  const advanced = await saveCounterAction(db, { type: 'add' });
  assert.deepEqual(advanced.state.position, { round: 2, count: 0 });
  db.close();

  const reopened = await openCounterStorage(factory);
  assert.deepEqual(await loadCounter(reopened), advanced.state);
  const undone = await saveCounterAction(reopened, { type: 'undo' });
  assert.deepEqual(undone.state.position, { round: 1, count: 1 });
  assert.deepEqual(await loadCounter(reopened), undone.state);
  reopened.close();
});

test('commits rapid actions in the order they were submitted', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const actions = ['add', 'add', 'nextRound', 'add', 'undo', 'add'];
  const results = await Promise.all(actions.map((type) => saveCounterAction(db, { type })));
  assert.deepEqual(results.map(({ state }) => [state.position.round, state.position.count]), [
    [1, 1], [1, 2], [2, 0], [2, 1], [2, 0], [2, 1],
  ]);
  assert.deepEqual(await loadCounter(db), results.at(-1).state);
  db.close();
});

test('an aborted save leaves the last committed state and allows the next action', async () => {
  const db = await openCounterStorage(new IDBFactory());
  const saved = await saveCounterAction(db, { type: 'add' });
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

  await assert.rejects(saveCounterAction(db, { type: 'nextRound' }), /aborted/);
  db.transaction = transaction;
  assert.deepEqual(await loadCounter(db), saved.state);
  const next = await saveCounterAction(db, { type: 'add' });
  assert.deepEqual(next.state.position, { round: 1, count: 2 });
  db.close();
});

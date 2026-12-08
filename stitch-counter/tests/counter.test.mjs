import assert from 'node:assert/strict';
import test from 'node:test';
import fixtures from './transitions.json' with { type: 'json' };
import { createCounter, getProgress, transition } from '../src/counter.ts';

function counter(defaultTarget = 24) {
  return createCounter('test-project', 'test-counter', defaultTarget);
}

for (const fixture of fixtures.cases) {
  test(fixture.name, () => {
    let state = counter(fixture.defaultTarget);
    state = {
      ...state,
      position: fixture.position ?? state.position,
      settings: { ...state.settings, autoAdvance: fixture.autoAdvance ?? false },
    };

    for (const [index, step] of fixture.steps.entries()) {
      const before = structuredClone(state);
      const result = transition(state, step.action);
      assert.deepEqual(state, before, 'Transition mutated its input');
      state = result.state;
      const { target, remaining, overage } = getProgress(state);
      assert.deepEqual(
        { ...state.position, target, overage, completedRound: result.completedRound },
        {
          round: step.round,
          count: step.count,
          target: step.target,
          overage: step.overage ?? 0,
          completedRound: step.completedRound,
        },
        `Step ${index + 1} (${step.action.type})`,
      );
      assert.equal(remaining, Math.max(0, step.target - step.count));
    }
  });
}

test('New state has stable IDs and a versioned round one position', () => {
  const state = counter();
  assert.deepEqual(state, {
    version: 1,
    projectId: 'test-project',
    counterId: 'test-counter',
    position: { round: 1, count: 0 },
    history: [],
    settings: { defaultTarget: 24, roundTargets: {}, autoAdvance: false },
  });
  assert.deepEqual(getProgress(state), { target: 24, remaining: 24, overage: 0 });
});

test('History keeps exactly the latest 50 counting positions', () => {
  let state = counter(100);
  for (let i = 0; i < 55; i++) state = transition(state, { type: 'add' }).state;
  assert.equal(state.history.length, 50);

  state = transition(state, { type: 'setDefaultTarget', target: 80 }).state;
  state = transition(state, { type: 'setAutoAdvance', enabled: true }).state;
  for (let count = 54; count >= 5; count--) {
    state = transition(state, { type: 'undo' }).state;
    assert.deepEqual(state.position, { round: 1, count });
  }
  assert.equal(state.history.length, 0);
  assert.strictEqual(transition(state, { type: 'undo' }).state, state);
  assert.equal(state.settings.defaultTarget, 80);
  assert.equal(state.settings.autoAdvance, true);
});

test('Invalid targets leave state and history unchanged', () => {
  const state = counter();
  for (const target of [0, -1, 2.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => counter(target), RangeError);
    assert.strictEqual(transition(state, { type: 'setDefaultTarget', target }).state, state);
    assert.strictEqual(transition(state, { type: 'setRoundTarget', round: 1, target }).state, state);
  }
  assert.strictEqual(transition(state, { type: 'setRoundTarget', round: 0, target: 2 }).state, state);
});

test('Enabling auto advance at an already complete position keeps the round', () => {
  const complete = transition(counter(1), { type: 'add' }).state;
  const enabled = transition(complete, { type: 'setAutoAdvance', enabled: true });
  assert.deepEqual(enabled.state.position, complete.position);
  assert.equal(enabled.completedRound, null);
  const over = transition(enabled.state, { type: 'add' });
  assert.deepEqual(over.state.position, { round: 1, count: 2 });
  assert.equal(over.completedRound, null);
});

test('Round and count stay within the safe integer range', () => {
  const limit = Number.MAX_SAFE_INTEGER;
  const initial = counter(limit);
  const state = {
    ...initial,
    position: { round: limit, count: limit - 1 },
    settings: { ...initial.settings, autoAdvance: true },
  };
  assert.strictEqual(transition(state, { type: 'nextRound' }).state, state);
  const completed = transition(state, { type: 'add' });
  assert.equal(completed.completedRound, limit);
  assert.deepEqual(completed.state.position, { round: limit, count: limit });
  assert.strictEqual(transition(completed.state, { type: 'add' }).state, completed.state);
});

test('batch counting stops at the target and each batch can be undone', () => {
  let state = counter(24);
  for (const count of [10, 20, 24]) {
    const result = transition(state, { type: 'addBatch', round: 1 });
    assert.equal(result.state.position.count, count);
    assert.equal(result.completedRound, count === 24 ? 1 : null);
    state = result.state;
  }
  assert.equal(transition(state, { type: 'addBatch', round: 1 }).state, state);
  assert.deepEqual(transition(state, { type: 'undo' }).state.position, { round: 1, count: 20 });
});

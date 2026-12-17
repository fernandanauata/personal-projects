import assert from 'node:assert/strict';
import test from 'node:test';
import fixtures from './transitions.json' with { type: 'json' };
import { createCounter, focusAfterRoundChange, getProgress, transition } from '../src/counter.ts';
import { parsePattern } from '../src/pattern.ts';

function counter(defaultTarget = 24) {
  return createCounter('test-project', 'test-counter', defaultTarget);
}

for (const fixture of fixtures.cases) {
  test(fixture.name, () => {
    let state = counter(fixture.defaultTarget);
    state = {
      ...state,
      position: fixture.position ?? state.position,
      settings: {
        ...state.settings,
        autoAdvance: fixture.autoAdvance ?? false,
        pattern: fixture.pattern ? { source: fixture.pattern, rounds: parsePattern(fixture.pattern).rounds } : null,
      },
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
      // Optional checks: a fixture step lists them only where they matter.
      const progress = getProgress(state);
      if ('patternFinished' in step) assert.equal(progress.patternFinished, step.patternFinished, `Step ${index + 1} patternFinished`);
      if ('pastPattern' in step) assert.equal(progress.pastPattern, step.pastPattern, `Step ${index + 1} pastPattern`);
      if ('history' in step) assert.equal(state.history.length, step.history, `Step ${index + 1} history`);
    }
  });
}

test('New state has stable IDs and a versioned round one position', () => {
  const state = counter();
  assert.deepEqual(state, {
    version: 2,
    projectId: 'test-project',
    counterId: 'test-counter',
    position: { round: 1, count: 0 },
    history: [],
    settings: { defaultTarget: 24, autoAdvance: false, pattern: null },
  });
  assert.deepEqual(getProgress(state), {
    target: 24, remaining: 24, overage: 0, patternRound: null, currentGroup: -1, patternFinished: false, pastPattern: false,
  });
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
  }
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

function withPattern(source, position, autoAdvance = false) {
  const state = counter();
  return {
    ...state,
    position,
    settings: { ...state.settings, autoAdvance, pattern: { source, rounds: parsePattern(source).rounds } },
  };
}

test('Undo after the last group returns to that group\'s start and checkGroup rejects stale taps', () => {
  const state = withPattern('R7: (5 sc, inc) x3 = 21\nR8: 21 st', { round: 7, count: 14 });
  assert.equal(getProgress(state).currentGroup, 2);
  assert.strictEqual(transition(state, { type: 'checkGroup', round: 7, index: 1 }).state, state);
  assert.strictEqual(transition(state, { type: 'checkGroup', round: 6, index: 2 }).state, state);
  const done = transition(state, { type: 'checkGroup', round: 7, index: 2 });
  assert.equal(done.completedRound, 7);
  assert.deepEqual(done.state.position, { round: 8, count: 0 });
  assert.deepEqual(transition(done.state, { type: 'undo' }).state.position, { round: 7, count: 14 });
  // Once every group is reached, nothing is left to check.
  const over = { ...state, position: { round: 7, count: 21 } };
  assert.equal(getProgress(over).currentGroup, -1);
  assert.strictEqual(transition(over, { type: 'checkGroup', round: 7, index: 2 }).state, over);
});

test('Without a pattern round, checkGroup does nothing', () => {
  const state = counter();
  assert.strictEqual(transition(state, { type: 'checkGroup', round: 1, index: 0 }).state, state);
});

test('The last pattern round stays finished instead of starting an extra round', () => {
  let state = withPattern('R1: 2 st\nR2: 1 st', { round: 2, count: 0 });
  state = { ...state, settings: { ...state.settings, autoAdvance: true } };
  assert.equal(getProgress(state).patternFinished, false);
  const done = transition(state, { type: 'add' });
  assert.equal(done.completedRound, 2);
  assert.deepEqual(done.state.position, { round: 2, count: 1 });
  assert.equal(getProgress(done.state).patternFinished, true);
  assert.equal(getProgress(done.state).pastPattern, false);
  // Batches and checks cannot go past the total.
  assert.strictEqual(transition(done.state, { type: 'addBatch', round: 2 }).state, done.state);
  assert.deepEqual(transition(done.state, { type: 'undo' }).state.position, { round: 2, count: 0 });
  // Keep counting starts a plain round with the default target.
  const extra = transition(done.state, { type: 'nextRound' }).state;
  assert.deepEqual(extra.position, { round: 3, count: 0 });
  assert.deepEqual(getProgress(extra), {
    target: 24, remaining: 24, overage: 0, patternRound: null, currentGroup: -1, patternFinished: false, pastPattern: true,
  });
  assert.equal(getProgress(createCounter('p', 'c', 24)).pastPattern, false);
});

test('Rapid taps past the end of the pattern leave one Undo step back into the last round', () => {
  let state = withPattern('R1: (sc, inc) x2 = 6', { round: 1, count: 5 });
  for (let tap = 0; tap < 4; tap++) state = transition(state, { type: 'add' }).state;
  assert.deepEqual(state.position, { round: 1, count: 6 });
  assert.equal(state.history.length, 1);
  assert.equal(getProgress(state).overage, 0);
  state = transition(state, { type: 'undo' }).state;
  assert.deepEqual(state.position, { round: 1, count: 5 });
  assert.equal(getProgress(state).patternFinished, false);
});

test('Focus moves after a round change only when a group check caused it', () => {
  assert.equal(focusAfterRoundChange(true, true), 'group');
  assert.equal(focusAfterRoundChange(true, false), 'add');
  assert.equal(focusAfterRoundChange(false, true), null);
  assert.equal(focusAfterRoundChange(false, false), null);
});

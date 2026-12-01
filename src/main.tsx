import { render } from 'preact';
import { useState } from 'preact/hooks';
import { createCounter, getProgress, isPositiveInteger, transition } from './counter.ts';
import type { CounterAction, Transition } from './counter.ts';

function Counter() {
  const [result, setResult] = useState<Transition>(() => ({
    state: createCounter('local-project', 'local-counter', 24),
    completedRound: null,
  }));
  const [targetDraft, setTargetDraft] = useState(String(result.state.settings.defaultTarget));
  const { state, completedRound } = result;
  const { round, count } = state.position;
  const { target, remaining, overage } = getProgress(state);
  const draftTarget = Number(targetDraft);

  function dispatch(action: CounterAction) {
    setResult((previous) => {
      const next = transition(previous.state, action);
      return next.state === previous.state ? previous : next;
    });
  }

  return (
    <main>
      <h1>Crochet Counter</h1>
      <p>Round {round}</p>
      <output>{count} of {target} stitches</output>
      <p>{remaining} remaining{overage > 0 && `, ${overage} over target`}</p>
      <p class="cue" role="status">{completedRound !== null && `Round ${completedRound} complete`}</p>

      <button class="add" disabled={count === Number.MAX_SAFE_INTEGER} onClick={() => dispatch({ type: 'add' })}>Add stitch</button>
      <div class="actions">
        <button disabled={state.history.length === 0} onClick={() => dispatch({ type: 'undo' })}>Undo</button>
        <button disabled={round === Number.MAX_SAFE_INTEGER} onClick={() => dispatch({ type: 'nextRound' })}>Next round</button>
        <button disabled={count === 0} onClick={() => {
          if (window.confirm('Reset the current round to zero stitches?')) {
            dispatch({ type: 'resetRound' });
          }
        }}>Reset round</button>
      </div>

      <form class="settings" onSubmit={(event) => {
        event.preventDefault();
        if (isPositiveInteger(draftTarget)) {
          dispatch({ type: 'setDefaultTarget', target: draftTarget });
        }
      }}>
        <label for="target">Default target</label>
        <input
          id="target"
          type="number"
          min="1"
          max={Number.MAX_SAFE_INTEGER}
          step="1"
          required
          value={targetDraft}
          onInput={(event) => setTargetDraft(event.currentTarget.value)}
        />
        <button type="submit" disabled={!isPositiveInteger(draftTarget) || draftTarget === state.settings.defaultTarget}>
          Apply target
        </button>
      </form>
      <label class="auto">
        <input
          type="checkbox"
          checked={state.settings.autoAdvance}
          onChange={(event) => dispatch({ type: 'setAutoAdvance', enabled: event.currentTarget.checked })}
        />
        Auto advance
      </label>
    </main>
  );
}

render(<Counter />, document.getElementById('app')!);

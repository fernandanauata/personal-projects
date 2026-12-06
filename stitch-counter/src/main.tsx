import { render } from 'preact';
import { useState } from 'preact/hooks';
import { getProgress, isPositiveInteger } from './counter.ts';
import type { CounterAction, CounterState, Transition } from './counter.ts';
import { useScreenWakeLock } from './wakeLock.ts';
import { loadCounter, openCounterStorage, saveCounterAction } from './storage.ts';

function Counter({ db, initialState }: { db: IDBDatabase; initialState: CounterState }) {
  const [result, setResult] = useState<Transition>({ state: initialState, completedRound: null });
  const [saveFailed, setSaveFailed] = useState(false);
  const [targetDraft, setTargetDraft] = useState(String(result.state.settings.defaultTarget));
  const wakeLock = useScreenWakeLock();
  const { state, completedRound } = result;
  const { round, count } = state.position;
  const { target, remaining, overage } = getProgress(state);
  const draftTarget = Number(targetDraft);

  function dispatch(action: CounterAction) {
    setSaveFailed(false);
    void saveCounterAction(db, action).then((next) => {
      if (next) setResult(next);
    }, () => setSaveFailed(true));
  }

  return (
    <main>
      <h1>Crochet Counter</h1>
      <p>Round {round}</p>
      <output>{count} of {target} stitches</output>
      <p>{remaining} remaining{overage > 0 && `, ${overage} over target`}</p>
      <p class="cue" role="status">{completedRound !== null && `Round ${completedRound} complete`}</p>

      {saveFailed && <p role="alert">Could not save that action. The last saved count is shown.</p>}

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
          onClick={(event) => {
            event.preventDefault();
            dispatch({ type: 'setAutoAdvance', enabled: event.currentTarget.checked });
          }}
        />
        Auto advance
      </label>
      <label class="auto">
        <input
          type="checkbox"
          checked={wakeLock.enabled}
          onChange={(event) => wakeLock.setPreference(event.currentTarget.checked)}
        />
        Keep screen awake
      </label>
      {wakeLock.enabled && wakeLock.unavailable && (
        <small role="status">
          Screen wake lock is unavailable. Try a longer Auto Lock time in Settings › Display &amp; Brightness › Auto Lock.
        </small>
      )}
    </main>
  );
}

const app = document.getElementById('app')!;
render(<p role="status">Loading counter…</p>, app);

async function start() {
  const db = await openCounterStorage();
  const initialState = await loadCounter(db);
  render(<Counter db={db} initialState={initialState} />, app);
}

void start().catch(() => {
  render(<p role="alert">Could not load the saved counter. Reload the page to try again.</p>, app);
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error) => {
    console.error('Could not enable offline use', error);
  });
}

import { useEffect, useRef } from 'preact/hooks';
import type { Project } from '../backup.ts';
import { getProgress } from '../counter.ts';
import type { CounterAction } from '../counter.ts';
import { useScreenWakeLock } from '../wakeLock.ts';

interface Props {
  project: Project;
  completedRound: number | null;
  tick: number;
  sound: boolean;
  keepScreenAwake: boolean;
  save: (action: CounterAction) => Promise<boolean>;
}

export function Counter({ project, completedRound, tick, sound, keepScreenAwake, save }: Props) {
  const unavailable = useScreenWakeLock(keepScreenAwake);
  const audio = useRef<AudioContext>();
  useEffect(() => () => {
    if (audio.current) void audio.current.close().catch(() => {});
  }, []);
  const { round, count } = project.position;
  const { target, remaining, overage } = getProgress(project);

  const guide = project.settings.roundGuides?.[round];
  const repeats = guide?.repeats ?? 0;
  const completedRepeats = repeats ? Math.min(repeats, Math.floor(count / (target / repeats))) : 0;
  const countingDone = remaining === 0;

  async function add(action: CounterAction) {
    let context: AudioContext | undefined;
    if (sound) {
      try {
        context = audio.current ??= new AudioContext();
        void context.resume().catch(() => {});
      } catch {
        // Audio is optional on browsers that restrict playback.
      }
    }
    if (!await save(action) || context?.state !== 'running') return;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = 660;
    volume.gain.setValueAtTime(0.08, context.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.08);
    tone.connect(volume).connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + 0.08);
  }

  return <>
    <h1>{project.name}</h1>
    <p>Round {round}</p>
    <output>{count} of {target} stitches</output>
    <p>{remaining} remaining{overage > 0 && `, ${overage} over target`}</p>
    {guide && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{guide.instruction}</p>}
    {repeats > 0 && <p>{completedRepeats} of {repeats} repeats complete</p>}
    <p class="cue" role="status">{completedRound !== null && `Round ${completedRound} complete`}</p>
    <button class="add" disabled={count === Number.MAX_SAFE_INTEGER} onClick={() => void add({ type: 'add' })}>
      <span key={tick} class={tick ? 'tap' : ''}>Add stitch</span>
    </button>
    <div class="actions">
      {repeats > 0
        ? <button disabled={countingDone} onClick={() => void add({ type: 'completeRepeat', round })}>Complete repeat</button>
        : <button disabled={countingDone} onClick={() => void add({ type: 'addBatch', round })}>
          {remaining > 0 && remaining < 10 ? `Add remaining ${remaining}` : '+10 stitches'}
        </button>}
      <button disabled={!project.history.length} onClick={() => void save({ type: 'undo' })}>Undo</button>
      <button disabled={round === Number.MAX_SAFE_INTEGER} onClick={() => void save({ type: 'nextRound' })}>Next round</button>
      <button disabled={!count} onClick={() => {
        if (window.confirm('Reset the current round to zero stitches?')) void save({ type: 'resetRound' });
      }}>Reset round</button>
    </div>
    {keepScreenAwake && unavailable && <small role="status">Screen wake lock is unavailable.</small>}
  </>;
}

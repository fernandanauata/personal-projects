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
  const list = useRef<HTMLOListElement>(null);
  const { round, count } = project.position;
  const { target, remaining, overage, patternRound, currentGroup, patternComplete } = getProgress(project);

  const boxes = patternRound?.checkboxes ?? [];
  // Keep the current group visible inside the list without moving the page.
  useEffect(() => {
    const box = list.current;
    const current = box?.querySelector<HTMLElement>('[data-current]');
    if (box && current) box.scrollTop = current.offsetTop - box.offsetTop - box.clientHeight / 2 + current.offsetHeight / 2;
  }, [round, currentGroup]);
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
    {patternRound && <p style={{ overflowWrap: 'anywhere' }}>{patternRound.source}</p>}
    {boxes.length > 0 && <section aria-label="Round checklist">
      <p class="muted">{currentGroup < 0 ? boxes.length : currentGroup} of {boxes.length} groups done</p>
      <ol class="groups" ref={list}>
        {boxes.map((box, index) => {
          const done = box.end <= count;
          const current = index === currentGroup;
          const start = index > 0 ? boxes[index - 1].end : 0;
          const detail = [
            box.repeatCount > 1 ? `${box.repeatNumber} of ${box.repeatCount}` : '',
            current && count > start ? `${count - start} of ${box.made} st` : `${box.made} st`,
          ].filter(Boolean).join(', ');
          return <li key={index}>
            <button role="checkbox" aria-checked={done} disabled={!current}
              class={done ? 'done' : current ? 'current' : ''}
              data-current={current ? 'true' : undefined}
              onClick={() => void add({ type: 'checkGroup', round, index })}>
              <span aria-hidden="true">{done ? '\u2713' : ''}</span>
              <span>{box.label}</span>
              <small>{detail}</small>
            </button>
          </li>;
        })}
      </ol>
    </section>}
    {patternComplete && <p>Pattern complete</p>}
    <p class="cue" role="status">{completedRound !== null && `Round ${completedRound} complete`}</p>
    <button class="add" disabled={count === Number.MAX_SAFE_INTEGER} onClick={() => void add({ type: 'add' })}>
      <span key={tick} class={tick ? 'tap' : ''}>Add stitch</span>
    </button>
    <div class="actions">
      <button disabled={countingDone} onClick={() => void add({ type: 'addBatch', round })}>
        {remaining > 0 && remaining < 10 ? `Add remaining ${remaining}` : '+10 stitches'}
      </button>
      <button disabled={!project.history.length} onClick={() => void save({ type: 'undo' })}>Undo</button>
      <button disabled={round === Number.MAX_SAFE_INTEGER} onClick={() => void save({ type: 'nextRound' })}>Next round</button>
      <button disabled={!count} onClick={() => {
        if (window.confirm('Reset the current round to zero stitches?')) void save({ type: 'resetRound' });
      }}>Reset round</button>
    </div>
    {keepScreenAwake && unavailable && <small role="status">Screen wake lock is unavailable.</small>}
  </>;
}

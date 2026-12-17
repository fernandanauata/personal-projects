import { useEffect, useRef, useState } from 'preact/hooks';
import { announce } from '../announcer.ts';
import type { Project } from '../backup.ts';
import { focusAfterRoundChange, getProgress, lastPatternRound } from '../counter.ts';
import type { CounterAction } from '../counter.ts';
import { inactive } from '../inactive.ts';
import { extraRound } from '../rounds.ts';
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
  const { target, remaining, overage, patternRound, currentGroup, patternFinished } = getProgress(project);
  const extra = extraRound(project);
  const finishedPanel = useRef<HTMLDivElement>(null);
  // When a tap finishes the pattern, Add stitch goes away, so focus moves to the panel that replaces it.
  useEffect(() => {
    if (!patternFinished || completedRound === null) return;
    finishedPanel.current?.focus();
    announce(`Pattern complete. All ${lastPatternRound(project.settings)} rounds done.`);
  }, [patternFinished, completedRound, tick]);

  const boxes = patternRound?.checkboxes ?? [];
  // Keep the current group in view by scrolling the list only, never the page. Focus stays put.
  useEffect(() => {
    const box = list.current;
    const current = box?.querySelector<HTMLElement>('[data-current]');
    if (!box || !current) return;
    // The list is positioned, so offsetTop is measured inside it. The margin leaves room for the focus ring.
    const margin = 5;
    const start = current.offsetTop - margin;
    const end = current.offsetTop + current.offsetHeight + margin;
    // The nearest position that shows the whole group.
    const top = Math.min(start, Math.max(box.scrollTop, end - box.clientHeight));
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ top, behavior: still ? 'auto' : 'smooth' });
  }, [round, currentGroup]);
  const countingDone = remaining === 0;
  const [unchecked, setUnchecked] = useState('');
  const addButton = useRef<HTMLButtonElement>(null);
  // The round a group check was pressed in. If that check finishes the round, the pressed row goes away.
  const checkedIn = useRef<number | null>(null);
  const shownRound = useRef(round);
  useEffect(() => {
    if (shownRound.current === round) return;
    const fromChecklist = checkedIn.current === shownRound.current;
    shownRound.current = round;
    checkedIn.current = null;
    const target = focusAfterRoundChange(fromChecklist, currentGroup >= 0);
    const element = target === 'group' ? list.current?.querySelector<HTMLElement>('[data-current]') : target === 'add' ? addButton.current : null;
    element?.focus({ preventScroll: true });
  }, [round]);

  function act(action: CounterAction) {
    setUnchecked('');
    if (action.type !== 'checkGroup') checkedIn.current = null;
    return save(action);
  }

  async function uncheck(index: number) {
    const last = (currentGroup < 0 ? boxes.length : currentGroup) - 1;
    if (!await act({ type: 'uncheckGroup', round, index })) return;
    const message = last > index ? `Groups ${index + 1} to ${last + 1} unchecked` : `Group ${index + 1} unchecked`;
    announce(message);
    setUnchecked(message);
  }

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
    if (!await act(action) || context?.state !== 'running') return;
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
    <p>Round {round}{extra && <> <span class="badge">Extra round {extra.number}</span></>}</p>
    {extra && <p class="muted">Not part of the pattern, which ended at R{extra.lastPatternRound}.</p>}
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
          // Keyed by round too, so a row from the finished round never carries focus into the next one.
          return <li key={`${round}:${index}`}>
            <button role="checkbox" aria-checked={done} {...inactive(!done && !current, 'why-group')}
              class={done ? 'done' : current ? 'current' : ''}
              data-current={current ? 'true' : undefined}
              onClick={() => {
                if (done) void uncheck(index);
                else if (current) {
                  checkedIn.current = round;
                  void add({ type: 'checkGroup', round, index });
                }
              }}>
              <span aria-hidden="true">{done ? '\u2713' : ''}</span>
              <span>{box.label}</span>
              <small>{detail}</small>
            </button>
          </li>;
        })}
      </ol>
      <span id="why-group" hidden>Finish group {currentGroup + 1} first.</span>
      {/* Below the list, so it never covers or moves the focused group. */}
      {unchecked && <p class="muted">{unchecked}</p>}
    </section>}
    <p class="cue" role="status">{completedRound !== null && !patternFinished && `Round ${completedRound} complete`}</p>
    {patternFinished
      ? <div class="add finished" ref={finishedPanel} tabIndex={-1}>
        <strong>Pattern complete</strong>
        <span>All {lastPatternRound(project.settings)} rounds done</span>
      </div>
      : <button class="add" ref={addButton} onClick={() => void add({ type: 'add' })}>
        <span key={tick} class={tick ? 'tap' : ''}>Add stitch</span>
      </button>}
    <div class="actions">
      {!patternFinished && <button {...inactive(countingDone, 'why-batch')} onClick={() => { if (!countingDone) void add({ type: 'addBatch', round }); }}>
        {remaining > 0 && remaining < 10 ? `Add remaining ${remaining}` : '+10 stitches'}
      </button>}
      <button {...inactive(!project.history.length, 'why-undo')} onClick={() => { if (project.history.length) void act({ type: 'undo' }); }}>Undo</button>
      <button onClick={() => void act({ type: 'nextRound' })}>{patternFinished ? 'Keep counting' : 'Next round'}</button>
      <button {...inactive(!count, 'why-reset')} onClick={() => {
        if (count && window.confirm('Reset the current round to zero stitches?')) void act({ type: 'resetRound' });
      }}>Reset round</button>
    </div>
    <span id="why-batch" hidden>This round has reached its target.</span>
    <span id="why-undo" hidden>Nothing to undo yet.</span>
    <span id="why-reset" hidden>This round is already at 0.</span>
    {keepScreenAwake && unavailable && <small role="status">Screen wake lock is unavailable.</small>}
  </>;
}

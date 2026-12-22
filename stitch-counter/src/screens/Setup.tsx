import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { announce } from '../announcer.ts';
import type { Project } from '../backup.ts';
import { isPositiveInteger } from '../counter.ts';
import type { CounterSettings } from '../counter.ts';
import { inactive } from '../inactive.ts';
import { parsePattern } from '../pattern.ts';
import { previewRows, summarizePattern } from '../patternPreview.ts';

interface Props {
  project: Project;
  /** Called whenever the form starts or stops differing from the saved project. */
  onDirtyChange: (dirty: boolean) => void;
  /** Resolves to whether the setup was saved. */
  save: (name: string, notes: string, settings: CounterSettings) => Promise<boolean>;
}

/** A save faster than this never shows "Saving…", so the button does not flicker. */
const slowSaveDelay = 500;

export function Setup({ project, onDirtyChange, save }: Props) {
  const [name, setName] = useState(project.name);
  const [notes, setNotes] = useState(project.notes);
  const [defaultTarget, setDefaultTarget] = useState(String(project.settings.defaultTarget));
  const [autoAdvance, setAutoAdvance] = useState(project.settings.autoAdvance);
  const [source, setSource] = useState(project.settings.pattern?.source ?? '');
  const [error, setError] = useState('');
  // Parsing is cheap (input is capped at 20,000 characters), so check on every edit.
  const parsed = useMemo(() => parsePattern(source), [source]);
  const rows = useMemo(() => previewRows(parsed.rounds), [parsed]);
  // The ref blocks a second submit at once. The state only turns on for a slow save.
  const saving = useRef(false);
  const [slow, setSlow] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const failure = useRef<HTMLParagraphElement>(null);

  // Compare with what saving would store: a trimmed name, and no source when no round parses.
  const dirty = name.trim() !== project.name
    || notes !== project.notes
    || Number(defaultTarget) !== project.settings.defaultTarget
    || autoAdvance !== project.settings.autoAdvance
    || (parsed.rounds.length ? source : '') !== (project.settings.pattern?.source ?? '');

  useEffect(() => {
    onDirtyChange(dirty);
    if (!dirty) return;
    // Also covers closing the tab and the Reload button, where the browser shows its own prompt.
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => () => onDirtyChange(false), []);
  // The button is at the end of a long form, so make sure the error under it is on screen.
  useEffect(() => {
    if (failed) failure.current?.scrollIntoView({ block: 'nearest' });
  }, [failed]);

  const done = saved && !dirty;
  // Unreadable pattern text does not count as a change, but Save must stay active to explain it.
  const unchanged = !dirty && !parsed.errors.length;
  const nameField = useRef<HTMLInputElement>(null);
  const targetField = useRef<HTMLInputElement>(null);
  const patternField = useRef<HTMLTextAreaElement>(null);

  function edited() {
    setSaved(false);
    setFailed(false);
  }

  async function submit() {
    if (saving.current || unchanged) return;
    setFailed(false);
    const invalid = !name.trim() ? nameField : !isPositiveInteger(Number(defaultTarget)) ? targetField : null;
    if (invalid) {
      setError('Enter a project name and a positive whole number for the default target.');
      invalid.current?.focus();
      return;
    }
    if (parsed.errors.length) {
      setError('Fix the pattern lines below. Nothing was saved.');
      patternField.current?.focus();
      return;
    }
    setError('');
    saving.current = true;
    const timer = window.setTimeout(() => {
      setSlow(true);
      announce('Saving setup');
    }, slowSaveDelay);
    const ok = await save(name, notes, {
      defaultTarget: Number(defaultTarget),
      autoAdvance,
      pattern: parsed.rounds.length ? { source, rounds: parsed.rounds } : null,
    });
    window.clearTimeout(timer);
    saving.current = false;
    setSlow(false);
    setSaved(ok);
    setFailed(!ok);
  }

  return <>
    <h1>Setup</h1>
    <form class="stack" noValidate onInput={edited} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <label>Project name<input ref={nameField} required value={name} onInput={(event) => setName(event.currentTarget.value)} /></label>
      <label>Default stitch target<input ref={targetField} type="number" min="1" required value={defaultTarget}
        onInput={(event) => setDefaultTarget(event.currentTarget.value)} /></label>
      <label>Pattern lines <span class="muted">(optional)</span>
        <textarea ref={patternField} rows={8} spellcheck={false} value={source} placeholder="R7: (5 sc, inc) x6 = 42"
          onInput={(event) => setSource(event.currentTarget.value)} />
      </label>
      {parsed.errors.length > 0 && <section class="error-list" aria-labelledby="pattern-errors">
        <h2 id="pattern-errors">{parsed.errors.length === 1 ? '1 line to fix' : `${parsed.errors.length} lines to fix`}</h2>
        <ul class="errors">{parsed.errors.map((entry, index) => <li key={index}>
          <strong>{entry.message}</strong>{entry.text && <code>{entry.text}</code>}
        </li>)}</ul>
      </section>}
      {source.trim() && <section aria-labelledby="pattern-preview">
        <h2 id="pattern-preview">Preview</h2>
        <p class="muted">{parsed.errors.length ? 'Lines that read correctly so far. ' : ''}{summarizePattern(parsed.rounds)}</p>
        {rows.length > 0 && <table class="preview">
          <thead><tr><th scope="col">Round</th><th scope="col">Groups</th><th scope="col">Stitches</th></tr></thead>
          <tbody>{rows.map((row, index) => <tr key={index}>
            <th scope="row">{row.label}{row.inMR && ' in MR'}{row.uncounted.length > 0 && <small class="muted"> {row.uncounted.join(', ')} not counted</small>}</th><td>{row.groups}</td><td>{row.total}</td>
          </tr>)}</tbody>
        </table>}
      </section>}
      <label class="toggle"><input type="checkbox" checked={autoAdvance}
        onChange={(event) => setAutoAdvance(event.currentTarget.checked)} /> Auto advance</label>
      <label>Notes <span class="muted">(optional)</span><textarea rows={4} value={notes}
        onInput={(event) => setNotes(event.currentTarget.value)} /></label>
      {error && <p role="alert">{error}</p>}
      {/* aria-disabled, not disabled, so focus stays on the button. submit ignores the click. */}
      <button class="primary" {...inactive(slow || unchanged, !slow && !done ? 'why-save' : undefined)}>
        {slow ? 'Saving…' : dirty ? 'Save changes' : done ? <>Saved <span aria-hidden="true">✓</span></> : 'Save setup'}
      </button>
      {unchanged && !slow && !done && <p class="muted" id="why-save">No changes to save.</p>}
      {failed && <p role="alert" ref={failure}>Couldn't save. Your changes are still here.</p>}
    </form>
  </>;
}

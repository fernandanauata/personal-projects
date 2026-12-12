import { useState } from 'preact/hooks';
import type { Project } from '../backup.ts';
import { isPositiveInteger } from '../counter.ts';
import type { CounterSettings } from '../counter.ts';
import { parsePattern } from '../pattern.ts';
import type { PatternError } from '../pattern.ts';

interface Props {
  project: Project;
  save: (name: string, notes: string, settings: CounterSettings) => Promise<void>;
}

// Plain pattern box for now. C3 adds the parsed preview.
export function Setup({ project, save }: Props) {
  const [name, setName] = useState(project.name);
  const [notes, setNotes] = useState(project.notes);
  const [defaultTarget, setDefaultTarget] = useState(String(project.settings.defaultTarget));
  const [autoAdvance, setAutoAdvance] = useState(project.settings.autoAdvance);
  const [source, setSource] = useState(project.settings.pattern?.source ?? '');
  const [error, setError] = useState('');
  const [patternErrors, setPatternErrors] = useState<PatternError[]>([]);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!name.trim() || !isPositiveInteger(Number(defaultTarget))) {
      setError('Enter a project name and a positive whole number for the default target.');
      return;
    }
    const parsed = parsePattern(source);
    setPatternErrors(parsed.errors);
    if (parsed.errors.length) {
      setError('Fix the pattern lines below. Nothing was saved.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await save(name, notes, {
        defaultTarget: Number(defaultTarget),
        autoAdvance,
        pattern: parsed.rounds.length ? { source, rounds: parsed.rounds } : null,
      });
    } finally {
      setSaving(false);
    }
  }

  return <>
    <h1>Setup</h1>
    <form class="stack" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <label>Project name<input required value={name} onInput={(event) => setName(event.currentTarget.value)} /></label>
      <label>Default stitch target<input type="number" min="1" required value={defaultTarget}
        onInput={(event) => setDefaultTarget(event.currentTarget.value)} /></label>
      <label>Pattern lines <span class="muted">(optional)</span>
        <textarea rows={8} value={source} placeholder="R7: (5 sc, inc) x6 = 42"
          onInput={(event) => setSource(event.currentTarget.value)} />
      </label>
      {patternErrors.length > 0 && <ul role="alert">{patternErrors.map((entry) => <li key={entry.message}>{entry.message}</li>)}</ul>}
      <label class="toggle"><input type="checkbox" checked={autoAdvance}
        onChange={(event) => setAutoAdvance(event.currentTarget.checked)} /> Auto advance</label>
      <label>Notes <span class="muted">(optional)</span><textarea rows={4} value={notes}
        onInput={(event) => setNotes(event.currentTarget.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button class="primary" disabled={saving}>Save setup</button>
    </form>
  </>;
}

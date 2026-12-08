import { useState } from 'preact/hooks';
import type { Project } from '../backup.ts';
import { isPositiveInteger } from '../counter.ts';
import type { CounterSettings } from '../counter.ts';

interface Props {
  project: Project;
  save: (name: string, notes: string, settings: CounterSettings) => Promise<void>;
}

export function Setup({ project, save }: Props) {
  const [name, setName] = useState(project.name);
  const [notes, setNotes] = useState(project.notes);
  const [defaultTarget, setDefaultTarget] = useState(String(project.settings.defaultTarget));
  const [autoAdvance, setAutoAdvance] = useState(project.settings.autoAdvance);
  const [overrides, setOverrides] = useState(
    Object.entries(project.settings.roundTargets).map(([round, target], id) => ({ id, round, target: String(target) })),
  );
  const [nextId, setNextId] = useState(overrides.length);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function update(id: number, field: 'round' | 'target', value: string) {
    setOverrides((rows) => rows.map((row) => row.id === id ? { ...row, [field]: value } : row));
  }

  async function submit() {
    const roundTargets: Record<number, number> = {};
    if (!name.trim() || !isPositiveInteger(Number(defaultTarget))) {
      setError('Enter a project name and a positive whole number for the default target.');
      return;
    }
    for (const row of overrides) {
      const round = Number(row.round);
      const target = Number(row.target);
      if (!isPositiveInteger(round) || !isPositiveInteger(target) || roundTargets[round] !== undefined) {
        setError('Use positive whole numbers and enter each round only once.');
        return;
      }
      roundTargets[round] = target;
    }
    setError('');
    setSaving(true);
    try {
      await save(name, notes, { defaultTarget: Number(defaultTarget), roundTargets, autoAdvance });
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
      <fieldset class="stack">
        <legend>Round overrides</legend>
        {overrides.map((row) => <div class="override" key={row.id}>
          <label>Round<input type="number" min="1" required value={row.round}
            onInput={(event) => update(row.id, 'round', event.currentTarget.value)} /></label>
          <label>Stitch target<input type="number" min="1" required value={row.target}
            onInput={(event) => update(row.id, 'target', event.currentTarget.value)} /></label>
          <button type="button" onClick={() => setOverrides((rows) => rows.filter(({ id }) => id !== row.id))}>Remove</button>
        </div>)}
        <button type="button" onClick={() => {
          setOverrides((rows) => [...rows, { id: nextId, round: '', target: '' }]);
          setNextId(nextId + 1);
        }}>Add override</button>
      </fieldset>
      <label class="toggle"><input type="checkbox" checked={autoAdvance}
        onChange={(event) => setAutoAdvance(event.currentTarget.checked)} /> Auto advance</label>
      <label>Notes <span class="muted">(optional)</span><textarea rows={4} value={notes}
        onInput={(event) => setNotes(event.currentTarget.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button class="primary" disabled={saving}>Save setup</button>
    </form>
  </>;
}

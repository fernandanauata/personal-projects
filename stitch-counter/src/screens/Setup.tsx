import { useState } from 'preact/hooks';
import type { Project } from '../backup.ts';
import { getProgress, isPositiveInteger } from '../counter.ts';
import type { CounterSettings, RoundGuide } from '../counter.ts';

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
    Object.entries(project.settings.roundTargets).map(([round, target], id) => {
      const guide = project.settings.roundGuides?.[Number(round)];
      return {
        id, round, target: String(target), instruction: guide?.instruction ?? '',
        repeats: guide?.repeats ? String(guide.repeats) : '',
      };
    }),
  );
  const [nextId, setNextId] = useState(overrides.length);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function update(id: number, field: 'round' | 'target' | 'instruction' | 'repeats', value: string) {
    setOverrides((rows) => rows.map((row) => row.id === id ? { ...row, [field]: value } : row));
  }

  async function submit() {
    const roundTargets: Record<number, number> = {};
    const roundGuides: Record<number, RoundGuide> = {};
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
      const instruction = row.instruction.trim();
      const repeats = Number(row.repeats);
      if (row.repeats && (!isPositiveInteger(repeats) || target % repeats !== 0 || !instruction)) {
        setError('For repeat tracking, enter instructions and a repeat count that divides evenly into the stitch target.');
        return;
      }
      roundTargets[round] = target;
      if (instruction) roundGuides[round] = { instruction, repeats };
    }
    setError('');
    setSaving(true);
    try {
      await save(name, notes, { defaultTarget: Number(defaultTarget), roundTargets, roundGuides, autoAdvance });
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
        {overrides.map((row) => <div class="stack" key={row.id}>
          <div class="override">
            <label>Round<input type="number" min="1" required value={row.round}
              onInput={(event) => update(row.id, 'round', event.currentTarget.value)} /></label>
            <label>Stitch target<input type="number" min="1" required value={row.target}
              onInput={(event) => update(row.id, 'target', event.currentTarget.value)} /></label>
            <button type="button" onClick={() => setOverrides((rows) => rows.filter(({ id }) => id !== row.id))}>Remove</button>
          </div>
          <label>Round instructions <span class="muted">(optional)</span>
            <textarea rows={3} value={row.instruction} placeholder="Paste a breakdown for this round"
              onInput={(event) => update(row.id, 'instruction', event.currentTarget.value)} />
          </label>
          <label>Equal repeats <span class="muted">(optional)</span>
            <input type="number" min="1" step="1" value={row.repeats}
              onInput={(event) => update(row.id, 'repeats', event.currentTarget.value)} />
          </label>
        </div>)}
        {!overrides.some((row) => Number(row.round) === project.position.round) &&
          <button type="button" onClick={() => {
            setOverrides((rows) => [...rows, {
              id: nextId, round: String(project.position.round), target: String(getProgress(project).target),
              instruction: '', repeats: '',
            }]);
            setNextId(nextId + 1);
          }}>Add instructions for round {project.position.round}</button>}
        <button type="button" onClick={() => {
          setOverrides((rows) => [...rows, { id: nextId, round: '', target: '', instruction: '', repeats: '' }]);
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

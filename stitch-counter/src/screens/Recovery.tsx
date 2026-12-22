import { useEffect, useRef, useState } from 'preact/hooks';
import { announce } from '../announcer.ts';
import type { Project } from '../backup.ts';
import { inactive } from '../inactive.ts';
import { isRawData, looksLikeBackup, planRecovery } from '../recovery.ts';
import type { RecoveryEntry, RecoveryPlan } from '../recovery.ts';

interface Props {
  projects: readonly Project[];
  blocked: boolean;
  /** Adds the projects to the app. Resolves to whether they were saved. */
  add: (projects: Project[]) => Promise<boolean>;
}

const statusText = {
  new: 'Can be recovered',
  copy: 'Can be recovered as a copy',
  same: 'Already in the app, skipped',
  invalid: 'Cannot be recovered',
};

/**
 * Recover projects from a saved data file. It shows what the file holds first, lets the user pick,
 * and only adds projects. Existing projects and settings are never replaced.
 */
export function Recovery({ projects, blocked, add }: Props) {
  const [plan, setPlan] = useState<RecoveryPlan | null>(null);
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (plan) heading.current?.focus();
  }, [plan]);

  const addable = plan?.entries.filter((entry) => entry.project && !skipped.has(entry.number)) ?? [];

  async function read(file: File) {
    setMessage('');
    setFailure('');
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      return setFailure('This file could not be read as saved data.');
    }
    if (looksLikeBackup(data)) return setFailure('This is a regular backup, not a saved data file. Use Import backup instead.');
    if (!isRawData(data)) return setFailure('This is not a saved data file. Choose the file from Download saved data.');
    try {
      const next = planRecovery(data, projects);
      setSkipped(new Set());
      setPlan(next);
      const found = next.entries.filter((entry) => entry.project).length;
      announce(`${found} of ${next.entries.length} projects can be recovered.`);
    } catch {
      setFailure('This saved data file is damaged and cannot be read.');
    }
  }

  function toggle(entry: RecoveryEntry) {
    const next = new Set(skipped);
    if (!next.delete(entry.number)) next.add(entry.number);
    setSkipped(next);
  }

  async function confirm() {
    if (busy || !addable.length) return;
    setBusy(true);
    const ok = await add(addable.map((entry) => entry.project!));
    setBusy(false);
    if (!ok) return setFailure('Could not add the projects. Nothing was changed.');
    const text = `Added ${addable.length} ${addable.length === 1 ? 'project' : 'projects'}. Your other projects and settings were not changed.`;
    setPlan(null);
    setMessage(text);
    announce(text);
    picker.current?.focus();
  }

  function cancel() {
    setPlan(null);
    picker.current?.focus();
  }

  return <section class="stack" aria-labelledby="recover-title">
    <h2 id="recover-title">Recover saved data</h2>
    <p class="muted">For the file from Download saved data on the load error screen. It only adds projects. Nothing here is replaced.</p>
    <label>Recover from saved data file<input ref={picker} type="file" accept=".json,application/json" {...inactive(blocked || busy, 'why-import')}
      onClick={(event) => { if (blocked || busy) event.preventDefault(); }}
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file && !blocked) void read(file);
      }} /></label>
    {failure && <p role="alert">{failure}</p>}
    {message && <p class="notice success">{message}</p>}
    {plan && <div class="stack">
      <h3 ref={heading} tabIndex={-1}>
        {plan.entries.length === 0 ? 'No projects in this file'
          : `${plan.entries.length} ${plan.entries.length === 1 ? 'project' : 'projects'} in this file`}
      </h3>
      {plan.exportedAt && <p class="muted">Saved {plan.exportedAt.slice(0, 10)}</p>}
      <ul class="recovery">
        {plan.entries.map((entry) => {
          const text = `${entry.name}${entry.resume ? `, ${entry.resume}` : ''}`;
          return <li key={entry.number}>
            {entry.project
              ? <label class="toggle"><input type="checkbox" checked={!skipped.has(entry.number)} onChange={() => toggle(entry)} />
                <span>{text}</span></label>
              : <span>{text}</span>}
            <small class="muted"> {statusText[entry.status]}.{entry.reason ? ` ${entry.reason}` : ''}</small>
          </li>;
        })}
      </ul>
      <div class="actions">
        <button class="primary" {...inactive(!addable.length || busy, 'why-recover')} onClick={() => void confirm()}>
          {addable.length === 1 ? 'Add 1 project' : `Add ${addable.length} projects`}
        </button>
        <button onClick={cancel}>Cancel</button>
      </div>
      <span id="why-recover" hidden>Select at least one project to add.</span>
      <p class="muted">Your current projects and settings stay as they are.</p>
    </div>}
  </section>;
}

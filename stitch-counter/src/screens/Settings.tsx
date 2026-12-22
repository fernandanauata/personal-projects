import type { Preferences, Project } from '../backup.ts';
import { inactive } from '../inactive.ts';
import { Recovery } from './Recovery.tsx';

declare const __VERSION__: string;
declare const __BUILD_ID__: string;

interface Props {
  preferences: Preferences;
  projects: readonly Project[];
  addProjects: (projects: Project[]) => Promise<boolean>;
  busy: boolean;
  setPreference: (key: 'sound' | 'keepScreenAwake', value: boolean) => void;
  exportBackup: () => void;
  importBackup: (file: File) => void;
}

export function Settings({ preferences, projects, addProjects, busy, setPreference, exportBackup, importBackup }: Props) {
  // While importing, every control is inactive. Preventing the click also stops a toggle or file picker.
  const blocked = inactive(busy, 'why-import');
  const block = (event: Event) => { if (busy) event.preventDefault(); };
  return <>
    <h1>Settings</h1>
    <div class="stack">
      <label class="toggle"><input type="checkbox" checked={preferences.sound} {...blocked} onClick={block}
        onChange={(event) => setPreference('sound', event.currentTarget.checked)} /> Stitch sound</label>
      <label class="toggle"><input type="checkbox" checked={preferences.keepScreenAwake} {...blocked} onClick={block}
        onChange={(event) => setPreference('keepScreenAwake', event.currentTarget.checked)} /> Keep screen awake on Counter</label>
      <section class="stack">
        <h2>Backup</h2>
        <button {...blocked} onClick={() => { if (!busy) exportBackup(); }}>Export backup</button>
        <label>Import backup<input type="file" accept=".json,application/json" {...blocked} onClick={block} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file && !busy) importBackup(file);
        }} /></label>
      </section>
      <Recovery projects={projects} blocked={busy} add={addProjects} />
      <p class="build">{__VERSION__} · {__BUILD_ID__}</p>
    </div>
  </>;
}

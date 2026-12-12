import type { Preferences } from '../backup.ts';

declare const __BUILD_ID__: string;

interface Props {
  preferences: Preferences;
  busy: boolean;
  setPreference: (key: keyof Preferences, value: boolean) => void;
  exportBackup: () => void;
  importBackup: (file: File) => void;
}

export function Settings({ preferences, busy, setPreference, exportBackup, importBackup }: Props) {
  return <>
    <h1>Settings</h1>
    <div class="stack">
      <label class="toggle"><input type="checkbox" checked={preferences.sound} disabled={busy}
        onChange={(event) => setPreference('sound', event.currentTarget.checked)} /> Stitch sound</label>
      <label class="toggle"><input type="checkbox" checked={preferences.keepScreenAwake} disabled={busy}
        onChange={(event) => setPreference('keepScreenAwake', event.currentTarget.checked)} /> Keep screen awake on Counter</label>
      <section class="stack">
        <h2>Backup</h2>
        <button disabled={busy} onClick={exportBackup}>Export backup</button>
        <label>Import backup<input type="file" accept=".json,application/json" disabled={busy} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) importBackup(file);
        }} /></label>
      </section>
      <p class="build">Build {__BUILD_ID__}</p>
    </div>
  </>;
}

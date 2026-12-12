import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { validateBackup } from './backup.ts';
import type { Backup, Preferences, Project } from './backup.ts';
import { Counter } from './screens/Counter.tsx';
import { Projects } from './screens/Projects.tsx';
import { Settings } from './screens/Settings.tsx';
import { Setup } from './screens/Setup.tsx';
import { createProject, loadBackup, openCounterStorage, replaceBackup, savePreference, saveProjectAction, whenWritesSettle } from './storage.ts';
import { watchForUpdates } from './update.ts';

type Page = 'Projects' | 'Counter' | 'Setup' | 'Settings';
type Banner = 'update' | 'stale' | null;

let banner: Banner = null;
const bannerListeners = new Set<(next: Banner) => void>();

function showBanner(next: Exclude<Banner, null>) {
  // A closed database outranks an update notice: both need a reload, but saving no longer works.
  if (banner === 'stale') return;
  banner = next;
  bannerListeners.forEach((listener) => listener(next));
}

let reloading = false;
async function reloadWhenSaved() {
  if (reloading) return;
  reloading = true;
  await whenWritesSettle();
  location.reload();
}

function UpdateBanner() {
  const [current, setCurrent] = useState(banner);
  useEffect(() => {
    bannerListeners.add(setCurrent);
    return () => void bannerListeners.delete(setCurrent);
  }, []);
  if (!current) return null;
  return <p role="status" class="update">
    {current === 'update' ? 'Update ready.' : 'A newer version is open. Reload to continue.'}
    <button class="primary" onClick={() => void reloadWhenSaved()}>Reload</button>
  </p>;
}

function App({ db, initial }: { db: IDBDatabase; initial: Backup }) {
  const [projects, setProjects] = useState(initial.projects);
  const [preferences, setPreferences] = useState(initial.preferences);
  const [selected, select] = useState(initial.projects.find(({ archived }) => !archived)?.counterId);
  const [requestedPage, setPage] = useState<Page>(selected ? 'Counter' : 'Projects');
  const [cue, setCue] = useState<{ id: string; round: number | null }>();
  const [tick, setTick] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const project = projects.find(({ counterId, archived }) => counterId === selected && !archived);

  const page = !project && (requestedPage === 'Counter' || requestedPage === 'Setup') ? 'Projects' : requestedPage;

  // Setup reports unsaved edits here so leaving the screen can ask first.
  const setupDirty = useRef(false);

  function navigate(next: Page) {
    if (next !== page && setupDirty.current && !window.confirm('Leave Setup? Your unsaved changes will be lost.')) return;
    setupDirty.current = false;
    setPage(next);
    setCue(undefined);
    setNotice('');
  }

  function apply(project: Project, deleted = false) {
    setProjects((existing) => {
      if (deleted) return existing.filter(({ counterId }) => counterId !== project.counterId);
      if (!existing.some(({ counterId }) => counterId === project.counterId)) return [...existing, project];
      return existing.map((item) => item.counterId === project.counterId ? project : item);
    });
  }

  async function save(id: string, action: Parameters<typeof saveProjectAction>[2]) {
    setError('');
    try {
      const result = await saveProjectAction(db, id, action);
      apply(result.project, result.deleted);
      return result;
    } catch {
      setError('Could not save the change. The last saved data is shown.');
    }
  }

  function open(id: string) {
    select(id);
    navigate('Counter');
  }

  /** Resolves to null on success, or the message to show beside the form. */
  async function create(name: string, startingRound: number): Promise<string | null> {
    setError('');
    try {
      const newProject = await createProject(db, name, startingRound);
      apply(newProject);
      open(newProject.counterId);
      return null;
    } catch {
      return 'Could not create the project. Nothing was added. Your entries are still here, so you can try again.';
    }
  }

  async function changePreference(key: keyof Preferences, value: boolean) {
    setError('');
    try {
      setPreferences(await savePreference(db, key, value));
    } catch {
      setError('Could not save the setting.');
    }
  }

  async function exportFile() {
    setNotice('');
    setError('');
    try {
      const backup = await loadBackup(db);
      const file = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'crochet-counter-backup.json';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      setError('Could not export the backup.');
    }
  }

  async function importFile(file: File) {
    setNotice('');
    setError('');
    setBusy(true);
    try {
      let backup: Backup;
      try {
        backup = validateBackup(JSON.parse(await file.text()));
      } catch {
        setError('This file is invalid or uses an unsupported backup version.');
        return;
      }
      if (!window.confirm(`Replace all saved projects and settings with this backup containing ${backup.projects.length} projects?`)) return;
      await replaceBackup(db, backup);
      setProjects(backup.projects);
      setPreferences(backup.preferences);
      select(backup.projects.find(({ archived }) => !archived)?.counterId);
      setCue(undefined);
      setNotice('Backup restored.');
    } catch {
      setError('Could not restore the backup. The last saved data is shown.');
    } finally {
      setBusy(false);
    }
  }

  return <main>
    <UpdateBanner />
    <nav aria-label="Screens">
      {(['Projects', 'Counter', 'Setup', 'Settings'] as const).map((item) =>
        <button key={item} aria-current={item === page ? 'page' : undefined}
          disabled={busy || ((item === 'Counter' || item === 'Setup') && !project)}
          onClick={() => navigate(item)}>{item}</button>,
      )}
    </nav>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {page === 'Projects' && <Projects projects={projects} open={open} create={create}
      rename={(id, name) => void save(id, { type: 'rename', name })}
      duplicate={(id) => void save(id, { type: 'duplicate' })}
      archive={(id, archived) => void save(id, { type: 'archive', archived })}
      remove={(id) => void save(id, { type: 'delete' })} />}
    {page === 'Counter' && project && <Counter key={project.counterId} project={project}
      completedRound={cue && cue.id === project.counterId ? cue.round : null}
      tick={tick} {...preferences} save={async (action) => {
        const result = await save(project.counterId, action);
        if (!result) return false;
        setCue({ id: project.counterId, round: result.completedRound });
        if (action.type === 'add' || action.type === 'addBatch' || action.type === 'checkGroup') setTick((value) => value + 1);
        return true;
      }} />}
    {page === 'Setup' && project && <Setup key={project.counterId} project={project} onDirtyChange={(dirty) => { setupDirty.current = dirty; }} save={async (name, notes, settings) => {
      if (await save(project.counterId, { type: 'setup', name, notes, settings })) setNotice('Setup saved.');
    }} />}
    {page === 'Settings' && <Settings preferences={preferences} busy={busy}
      setPreference={(key, value) => void changePreference(key, value)}
      exportBackup={() => void exportFile()} importBackup={(file) => void importFile(file)} />}
  </main>;
}

const app = document.getElementById('app')!;
render(<p role="status">Loading counter…</p>, app);

async function start() {
  const db = await openCounterStorage(indexedDB, () => showBanner('stale'));
  const initial = await loadBackup(db);
  render(<App db={db} initial={initial} />, app);
}

void start().catch(() => {
  render(<p role="alert">Could not load the saved projects. Reload the page to try again.</p>, app);
});

if (import.meta.env.PROD) watchForUpdates(`${import.meta.env.BASE_URL}sw.js`, () => showBanner('update'));

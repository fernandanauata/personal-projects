import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { announce, mountAnnouncer } from './announcer.ts';
import { validateBackup } from './backup.ts';
import { isRawData } from './recovery.ts';
import type { Backup, Project, ResumePage } from './backup.ts';
import { downloadJson } from './download.ts';
import { inactive } from './inactive.ts';
import { Counter } from './screens/Counter.tsx';
import { resolveLaunch } from './rounds.ts';
import { Projects } from './screens/Projects.tsx';
import { Rounds } from './screens/Rounds.tsx';
import { Settings } from './screens/Settings.tsx';
import { Setup } from './screens/Setup.tsx';
import { addProjects, createProject, loadBackup, openCounterStorage, readRawData, replaceBackup, savePreference, savePreferences, saveProjectAction, whenWritesSettle } from './storage.ts';
import { watchForUpdates } from './update.ts';

type Page = ResumePage | 'Settings';
type Banner = 'update' | 'stale' | null;

const bannerText = { update: 'Update ready.', stale: 'A newer version is open. Reload to continue.' };

let banner: Banner = null;
const bannerListeners = new Set<(next: Banner) => void>();

function showBanner(next: Exclude<Banner, null>) {
  // A closed database outranks an update notice: both need a reload, but saving no longer works.
  if (banner === 'stale' || banner === next) return;
  banner = next;
  announce(bannerText[next]);
  bannerListeners.forEach((listener) => listener(next));
}

function UpdateBanner() {
  const [current, setCurrent] = useState(banner);
  const [pending, setPending] = useState(false);
  const reloading = useRef(false);
  useEffect(() => {
    bannerListeners.add(setCurrent);
    return () => void bannerListeners.delete(setCurrent);
  }, []);
  if (!current) return null;

  async function reload() {
    if (reloading.current) return;
    reloading.current = true;
    setPending(true);
    announce('Reloading');
    await whenWritesSettle();
    location.reload();
    // Still here if the browser's unsaved changes prompt was cancelled, so allow another try.
    window.setTimeout(() => {
      reloading.current = false;
      setPending(false);
    }, 1000);
  }

  return <p class="update">
    {bannerText[current]}
    <button class="primary" {...inactive(pending)} onClick={() => void reload()}>{pending ? 'Reloading' : 'Reload'}</button>
  </p>;
}

function App({ db, initial }: { db: IDBDatabase; initial: Backup }) {
  const [projects, setProjects] = useState(initial.projects);
  const [preferences, setPreferences] = useState(initial.preferences);
  // Reopen the project and page from the last visit, or the first active project's Counter.
  const launch = useRef(resolveLaunch(initial.projects, initial.preferences)).current;
  const [selected, select] = useState(launch.id);
  const [requestedPage, setPage] = useState<Page>(launch.page);
  const [cue, setCue] = useState<{ id: string; round: number | null }>();
  const [tick, setTick] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const project = projects.find(({ counterId, archived }) => counterId === selected && !archived);

  const page = !project && (requestedPage === 'Counter' || requestedPage === 'Setup' || requestedPage === 'Rounds') ? 'Projects' : requestedPage;

  // Remember where the user is. Settings is skipped, so a launch never lands there. A failed write is
  // ignored, since resuming is a convenience and the count itself is saved separately.
  const lastProject = project?.counterId ?? null;
  useEffect(() => {
    if (page === 'Settings' || (preferences.lastProject === lastProject && preferences.lastPage === page)) return;
    savePreferences(db, { lastProject, lastPage: page }).then(setPreferences, () => {});
  }, [page, lastProject]);

  // Each screen gets its own title, so the tab and a screen reader say where the user is.
  useEffect(() => {
    document.title = `${page} · Crochet Counter`;
  }, [page]);

  // After a user chosen screen change, focus lands on the new screen's heading, so the change is spoken
  // and the next Tab reaches the screen's content instead of the navigation again. A launch does not move focus.
  const focusHeading = useRef(false);
  useEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    const heading = document.querySelector<HTMLElement>('main h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [page]);

  // Setup reports unsaved edits here so leaving the screen can ask first.
  const setupDirty = useRef(false);

  /** Shows a message on the page and speaks it. */
  function say(message: string) {
    setNotice(message);
    announce(message);
  }

  function navigate(next: Page) {
    if (next !== page && setupDirty.current && !window.confirm('Leave Setup? Your unsaved changes will be lost.')) return;
    setupDirty.current = false;
    focusHeading.current = next !== page;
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

  /** Runs a project list action, then shows and speaks its result. Resolves to whether it was saved. */
  async function act(id: string, action: Parameters<typeof saveProjectAction>[2], message: string) {
    setNotice('');
    const saved = Boolean(await save(id, action));
    if (saved) say(message);
    return saved;
  }

  function nameOf(id: string) {
    return projects.find(({ counterId }) => counterId === id)?.name ?? 'project';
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

  async function changePreference(key: 'sound' | 'keepScreenAwake', value: boolean) {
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
      const name = 'crochet-counter-backup.json';
      downloadJson(await loadBackup(db), name);
      say(`Backup downloaded as ${name}`);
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
      let data: unknown;
      try {
        data = JSON.parse(await file.text());
      } catch {
        setError('This file is invalid or uses an unsupported backup version.');
        return;
      }
      if (isRawData(data)) {
        setError('This is a saved data file, not a backup. Use Recover from saved data file below, which adds projects without replacing anything.');
        return;
      }
      try {
        backup = validateBackup(data);
      } catch {
        setError('This file is invalid or uses an unsupported backup version.');
        return;
      }
      if (!window.confirm(`Replace all saved projects and settings with this backup containing ${backup.projects.length} projects?`)) return;
      say('Importing backup');
      await replaceBackup(db, backup);
      setProjects(backup.projects);
      setPreferences(backup.preferences);
      select(resolveLaunch(backup.projects, backup.preferences).id);
      setCue(undefined);
      say('Backup restored.');
    } catch {
      setNotice('');
      setError('Could not restore the backup. The last saved data is shown.');
    } finally {
      setBusy(false);
    }
  }

  /** Adds recovered projects. Nothing existing is touched, so no confirm is needed beyond the preview. */
  async function addRecovered(recovered: Project[]) {
    setError('');
    try {
      const added = await addProjects(db, recovered);
      setProjects((existing) => [...existing, ...added]);
      return true;
    } catch {
      return false;
    }
  }

  return <main>
    <UpdateBanner />
    <nav aria-label="Screens">
      {(['Projects', 'Counter', 'Rounds', 'Setup', 'Settings'] as const).map((item) => {
        const why = busy ? 'why-import' : !project && (item === 'Counter' || item === 'Rounds' || item === 'Setup') ? 'why-project' : undefined;
        return <button key={item} aria-current={item === page ? 'page' : undefined} {...inactive(Boolean(why), why)}
          onClick={() => { if (!why) navigate(item); }}>{item}</button>;
      })}
    </nav>
    <span id="why-import" hidden>Importing a backup. Please wait.</span>
    <span id="why-project" hidden>Open or create a project first.</span>
    {error && <p role="alert">{error}</p>}
    {/* Projects places its own message beside the project it is about. */}
    {notice && page !== 'Projects' && <p class={busy ? 'notice' : 'notice success'}>{notice}</p>}
    {page === 'Projects' && <Projects projects={projects} notice={notice} open={open} create={create}
      rename={(id, name) => void act(id, { type: 'rename', name }, `Renamed to ${name.trim()}`)}
      duplicate={(id) => void act(id, { type: 'duplicate' }, `Duplicated ${nameOf(id)}`)}
      archive={(id, archived) => act(id, { type: 'archive', archived }, `${archived ? 'Archived' : 'Restored'} ${nameOf(id)}`)}
      remove={(id) => act(id, { type: 'delete' }, `Deleted ${nameOf(id)}`)} />}
    {page === 'Counter' && project && <Counter key={project.counterId} project={project}
      completedRound={cue && cue.id === project.counterId ? cue.round : null}
      tick={tick} sound={preferences.sound} keepScreenAwake={preferences.keepScreenAwake} save={async (action) => {
        const result = await save(project.counterId, action);
        if (!result) return null;
        setCue({ id: project.counterId, round: result.completedRound });
        if (action.type === 'add' || action.type === 'addBatch' || action.type === 'checkGroup') setTick((value) => value + 1);
        return result;
      }} />}
    {page === 'Rounds' && project && <Rounds key={project.counterId} project={project} openCounter={() => navigate('Counter')} />}
    {page === 'Setup' && project && <Setup key={project.counterId} project={project} onDirtyChange={(dirty) => { setupDirty.current = dirty; }} save={async (name, notes, settings) => {
      // Setup shows its own failure under the Save button, so this skips the page level error.
      setError('');
      try {
        const result = await saveProjectAction(db, project.counterId, { type: 'setup', name, notes, settings });
        apply(result.project);
        announce(`Setup saved for ${result.project.name}`);
        return true;
      } catch {
        return false;
      }
    }} />}
    {page === 'Settings' && <Settings preferences={preferences} projects={projects} addProjects={addRecovered} busy={busy}
      setPreference={(key, value) => void changePreference(key, value)}
      exportBackup={() => void exportFile()} importBackup={(file) => void importFile(file)} />}
  </main>;
}

/**
 * Shown when the saved data cannot be opened. Nothing was changed, so offer a reload and a copy of
 * the data exactly as saved, which a later fix can restore.
 */
function LoadError() {
  const [message, setMessage] = useState('');
  async function downloadRaw() {
    const name = 'crochet-counter-raw-data.json';
    let text: string;
    try {
      downloadJson(await readRawData(), name);
      text = `Saved data downloaded as ${name}. Keep this file.`;
    } catch {
      text = 'Could not read the saved data. Nothing was changed.';
    }
    setMessage(text);
    announce(text);
  }
  return <main>
    <p role="alert">Could not load the saved projects. Nothing was changed.</p>
    <p>Reload to try again. If this keeps happening, download a copy of the saved data and keep it.</p>
    <div class="actions">
      <button class="primary" onClick={() => location.reload()}>Reload</button>
      <button onClick={() => void downloadRaw()}>Download saved data</button>
    </div>
    {message && <p class="notice">{message}</p>}
  </main>;
}

const app = document.getElementById('app')!;
mountAnnouncer();
render(<p role="status">Loading counter…</p>, app);

async function start() {
  const db = await openCounterStorage(indexedDB, () => showBanner('stale'));
  const initial = await loadBackup(db);
  render(<App db={db} initial={initial} />, app);
}

void start().catch(() => {
  render(<LoadError />, app);
});

if (import.meta.env.PROD) watchForUpdates(`${import.meta.env.BASE_URL}sw.js`, () => showBanner('update'));

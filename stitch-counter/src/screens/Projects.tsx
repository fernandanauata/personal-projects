import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Project } from '../backup.ts';
import { getProgress, isPositiveInteger } from '../counter.ts';
import { inactive } from '../inactive.ts';

interface Props {
  projects: Project[];
  /** The result of the last project action, already spoken by the announcer. */
  notice: string;
  open: (id: string) => void;
  /** Resolves to null once the project is saved, or to an error message. */
  create: (name: string, startingRound: number) => Promise<string | null>;
  rename: (id: string, name: string) => void;
  duplicate: (id: string) => void;
  /** Resolves to whether the change was saved. */
  archive: (id: string, archived: boolean) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
}

export function Projects({ projects, notice, open, create, rename, duplicate, archive, remove }: Props) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [startingRound, setStartingRound] = useState('1');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const nameField = useRef<HTMLInputElement>(null);
  const roundField = useRef<HTMLInputElement>(null);

  // Archive, Restore and Delete take the focused button away, so focus moves to a neighbour.
  const headings = useRef(new Map<string, HTMLHeadingElement>());
  const title = useRef<HTMLHeadingElement>(null);
  const [focusNext, setFocusNext] = useState<{ id?: string }>();
  useEffect(() => {
    if (!focusNext) return;
    // An emptied list falls back to the Projects heading, since the Archived heading goes with it.
    (headings.current.get(focusNext.id ?? '') ?? title.current)?.focus();
  }, [focusNext]);

  // The message sits in the page flow above the project it is about, so it pushes content
  // down and never covers anything, including the focused element.
  const [noticeAt, setNoticeAt] = useState<string>();
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    message.current?.scrollIntoView({ block: 'nearest' });
    // The new line pushes content down, so bring the focused control back if it left the screen.
    if (message.current) document.activeElement?.scrollIntoView({ block: 'nearest' });
  }, [notice, focusNext]);
  const anchored = projects.some(({ counterId }) => counterId === noticeAt);
  const noticeLine = notice && <p class="notice success" ref={message}>{notice}</p>;

  async function removeFromList(project: Project, change: () => Promise<boolean>) {
    const ids = projects.filter(({ archived }) => archived === project.archived).map(({ counterId }) => counterId);
    const index = ids.indexOf(project.counterId);
    const id = ids[index + 1] ?? ids[index - 1];
    setNoticeAt(id);
    if (await change()) setFocusNext({ id });
  }

  function list(archived: boolean) {
    return projects.filter((project) => project.archived === archived).map((project) => {
      const id = project.counterId;
      return <Fragment key={id}>
      {noticeAt === id && noticeLine}
      <article>
        <h2 tabIndex={-1} ref={(element) => {
          if (element) headings.current.set(id, element);
          else headings.current.delete(id);
        }}>{project.name}</h2>
        <p>Round {project.position.round} · {project.position.count} of {getProgress(project).target} stitches</p>
        <div class="actions">
          {!archived && <button onClick={() => open(id)}>Open counter</button>}
          <button onClick={() => {
            const name = window.prompt('Project name', project.name);
            if (!name?.trim()) return;
            setNoticeAt(id);
            rename(id, name);
          }}>Rename</button>
          <button onClick={() => {
            setNoticeAt(id);
            duplicate(id);
          }}>Duplicate</button>
          <button onClick={() => void removeFromList(project, () => archive(id, !archived))}>{archived ? 'Restore' : 'Archive'}</button>
          <button onClick={() => {
            if (window.confirm(`Delete “${project.name}” and its count history? This is permanent.`)) void removeFromList(project, () => remove(id));
          }}>Delete</button>
        </div>
      </article>
      </Fragment>;
    });
  }

  const active = list(false);
  const archived = list(true);
  return <>
    <h1 tabIndex={-1} ref={title}>Projects</h1>
    {!anchored && noticeLine}
    {creating ? <form class="stack" noValidate onSubmit={(event) => {
      event.preventDefault();
      if (pending) return;
      const round = Number(startingRound);
      const invalid = !name.trim() ? nameField : !isPositiveInteger(round) ? roundField : null;
      if (invalid) {
        setError('Enter a project name and a positive whole starting round.');
        invalid.current?.focus();
        return;
      }
      setError('');
      setPending(true);
      // The form stays open and keeps its values until the save succeeds.
      void create(name.trim(), round).then((failure) => {
        if (!failure) return;
        setError(failure);
        setPending(false);
      });
    }}>
      <label>Project name<input ref={nameField} required value={name} onInput={(event) => setName(event.currentTarget.value)} /></label>
      <label>Starting round<input ref={roundField} type="number" min="1" step="1" required value={startingRound}
        onInput={(event) => setStartingRound(event.currentTarget.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <div class="actions">
        {/* aria-disabled, not disabled, so focus stays put while saving. The submit handler and Cancel ignore clicks. */}
        <button class="primary" {...inactive(pending, 'why-creating')}>Create project</button>
        <button type="button" {...inactive(pending, 'why-creating')} onClick={() => { if (!pending) setCreating(false); }}>Cancel</button>
      </div>
      <span id="why-creating" hidden>Saving your project.</span>
    </form> : <button class="primary" onClick={() => {
      setName('');
      setStartingRound('1');
      setError('');
      setPending(false);
      setCreating(true);
    }}>New project</button>}
    {active.length ? active : <p class="empty">No active projects.</p>}
    {archived.length > 0 && <section aria-label="Archived projects"><h2>Archived projects</h2>{archived}</section>}
  </>;
}

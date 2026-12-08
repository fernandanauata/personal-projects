import type { Project } from '../backup.ts';
import { getProgress } from '../counter.ts';

interface Props {
  projects: Project[];
  open: (id: string) => void;
  create: (name: string) => void;
  rename: (id: string, name: string) => void;
  duplicate: (id: string) => void;
  archive: (id: string, archived: boolean) => void;
  remove: (id: string) => void;
}

export function Projects({ projects, open, create, rename, duplicate, archive, remove }: Props) {
  function list(archived: boolean) {
    return projects.filter((project) => project.archived === archived).map((project) => {
      const id = project.counterId;
      return <article key={id}>
        <h2>{project.name}</h2>
        <p>Round {project.position.round} · {project.position.count} of {getProgress(project).target} stitches</p>
        <div class="actions">
          {!archived && <button onClick={() => open(id)}>Open counter</button>}
          <button onClick={() => {
            const name = window.prompt('Project name', project.name);
            if (name?.trim()) rename(id, name);
          }}>Rename</button>
          <button onClick={() => duplicate(id)}>Duplicate</button>
          <button onClick={() => archive(id, !archived)}>{archived ? 'Restore' : 'Archive'}</button>
          <button onClick={() => {
            if (window.confirm(`Delete “${project.name}” and its count history? This is permanent.`)) remove(id);
          }}>Delete</button>
        </div>
      </article>;
    });
  }

  const active = list(false);
  const archived = list(true);
  return <>
    <h1>Projects</h1>
    <button class="primary" onClick={() => {
      const name = window.prompt('New project name');
      if (name?.trim()) create(name);
    }}>New project</button>
    {active.length ? active : <p class="empty">No active projects.</p>}
    {archived.length > 0 && <section aria-label="Archived projects"><h2>Archived projects</h2>{archived}</section>}
  </>;
}

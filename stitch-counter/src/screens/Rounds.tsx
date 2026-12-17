import { useEffect, useRef } from 'preact/hooks';
import type { Project } from '../backup.ts';
import { extraRound, resumeText, roundRows } from '../rounds.ts';

interface Props {
  project: Project;
  openCounter: () => void;
}

const statusText = { done: 'Done', current: 'Current', upcoming: 'Upcoming' };

export function Rounds({ project, openCounter }: Props) {
  const rows = roundRows(project);
  const current = useRef<HTMLLIElement>(null);
  // Bring the current round into view on arrival. Focus is left alone, as on the other screens.
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    current.current?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  }, []);
  const extra = extraRound(project);
  const hasCurrent = Boolean(extra) || rows.some(({ status }) => status === 'current');

  return <>
    <h1>Rounds</h1>
    <p>{project.name} · {resumeText(project)}</p>
    {rows.length === 0
      ? <p class="empty">This project has no pattern lines. Add them in Setup to see every round here.</p>
      : <>
        {/* The current row links to Counter. This covers a finished pattern or a round with no line. */}
        {!hasCurrent && <button onClick={openCounter}>Open counter</button>}
        <ol class="rounds" aria-label="Pattern rounds">
          {rows.map(({ round, total, source, status }) => <li key={round} ref={status === 'current' ? current : undefined}
            class={status} aria-current={status === 'current' ? 'step' : undefined}>
            <span class="mark" aria-hidden="true">{status === 'done' ? '✓' : status === 'current' ? '▶' : ''}</span>
            <span class="what"><strong>R{round}</strong> <span class="state">{statusText[status]}</span>
              <small class="muted"> · {total} st</small>
              <small class="muted line">{source}</small></span>
            {status === 'current' && <button class="primary" onClick={openCounter}>
              Open counter<span class="sr-only"> for round {round}</span>
            </button>}
          </li>)}
          {/* Rounds after the pattern ended are counted, but they are not pattern rounds, so they get their own row. */}
          {extra && <li ref={current} class="current extra" aria-current="step">
            <span class="mark" aria-hidden="true">▶</span>
            <span class="what"><strong>R{extra.round}</strong> <span class="state">Current</span>
              <small class="muted"> · {extra.target} st</small>
              <small class="muted line">Extra round {extra.number}, not part of the pattern</small></span>
            <button class="primary" onClick={openCounter}>
              Open counter<span class="sr-only"> for extra round {extra.number}</span>
            </button>
          </li>}
        </ol>
      </>}
  </>;
}

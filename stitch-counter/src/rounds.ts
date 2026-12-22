import type { Preferences, Project, ResumePage } from './backup.ts';
import { getProgress, lastPatternRound, patternRoundCount } from './counter.ts';

export type RoundStatus = 'done' | 'current' | 'upcoming';

export interface RoundRow {
  round: number;
  total: number;
  /** The pattern line the round came from. Every round of a range shares it. */
  source: string;
  status: RoundStatus;
}

/**
 * One row per pattern round in round order, marked done, current or upcoming.
 * A round before the position is done. The round at the position is current, except on the
 * last pattern round once it has reached its total, which is done. A position past the pattern,
 * or on a round with no pattern line, leaves no current row.
 */
export function roundRows(project: Project): RoundRow[] {
  const rounds = project.settings.pattern?.rounds ?? [];
  const { patternFinished } = getProgress(project);
  const here = project.position.round;
  return [...rounds].sort((a, b) => a.round - b.round).map(({ round, total, source }) => ({
    round,
    total,
    source,
    status: round < here || (round === here && patternFinished) ? 'done' : round === here ? 'current' : 'upcoming',
  }));
}

/**
 * The round being worked after the pattern ended with Keep counting, numbered from 1, or null.
 * Such a round is not part of the pattern, so the screens mark it apart from the pattern rounds.
 */
export function extraRound(project: Project): { round: number; number: number; lastPatternRound: number; target: number } | null {
  const { pastPattern, target } = getProgress(project);
  if (!pastPattern) return null;
  const last = lastPatternRound(project.settings);
  return { round: project.position.round, number: project.position.round - last, lastPatternRound: last, target };
}

/** Where a project stopped, such as "R23, stitch 14 of 42", or "R7, extra round 1 after the pattern, stitch 3 of 24". */
export function resumeText(project: Project): string {
  const { round, count } = project.position;
  const { target, patternFinished } = getProgress(project);
  if (patternFinished) return 'Pattern complete';
  const extra = extraRound(project);
  return `R${round}, ${extra ? `extra round ${extra.number} after the pattern, ` : ''}stitch ${count} of ${target}`;
}

/** The project and page to open at launch. Falls back to the first active project's Counter. */
export function resolveLaunch(projects: readonly Project[], { lastProject, lastPage }: Preferences): { id?: string; page: ResumePage } {
  const remembered = projects.find(({ counterId, archived }) => counterId === lastProject && !archived);
  if (remembered) return { id: remembered.counterId, page: lastPage };
  const first = projects.find(({ archived }) => !archived);
  return first ? { id: first.counterId, page: 'Counter' } : { page: 'Projects' };
}

/** "All 3 rounds done". Counts the rounds in the pattern, not the highest label, so R1, R2, R4 is 3. */
export function allRoundsDone(project: Project): string {
  const count = patternRoundCount(project.settings);
  return `All ${count} ${count === 1 ? 'round' : 'rounds'} done`;
}

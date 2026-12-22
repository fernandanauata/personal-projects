import { uncountedStep } from './pattern.ts';
import type { PatternRound } from './pattern.ts';

export interface PreviewRow {
  /** Display label, such as "R7" or "R8 to R12". */
  label: string;
  /** Checkboxes in one round of this row. */
  groups: number;
  /** Stitches made in one round of this row. */
  total: number;
  inMR: boolean;
  /** ch and sl st steps in the line. They make no stitch, so the preview says they are not counted. */
  uncounted: string[];
  /** Source line, trimmed. */
  source: string;
}

/** One row per source line. A range such as R8 to R12 becomes a single row. */
export function previewRows(rounds: PatternRound[]): PreviewRow[] {
  const rows: PreviewRow[] = [];
  let first: PatternRound | null = null;
  let last: PatternRound | null = null;
  const flush = () => {
    if (!first || !last) return;
    rows.push({
      label: first.round === last.round ? `R${first.round}` : `R${first.round} to R${last.round}`,
      groups: first.checkboxes.length,
      total: first.total,
      inMR: first.inMR,
      uncounted: first.notes.filter((note) => uncountedStep(note) !== null),
      source: first.source,
    });
  };
  for (const round of rounds) {
    if (first && last && round.line === first.line) {
      last = round;
      continue;
    }
    flush();
    first = round;
    last = round;
  }
  flush();
  return rows;
}

export function summarizePattern(rounds: PatternRound[]): string {
  if (!rounds.length) return 'No pattern lines.';
  const lines = previewRows(rounds).length;
  const stitches = rounds.reduce((sum, round) => sum + round.total, 0);
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return `${count(rounds.length, 'round', 'rounds')} from ${count(lines, 'line', 'lines')}, ${count(stitches, 'stitch', 'stitches')} in all.`;
}

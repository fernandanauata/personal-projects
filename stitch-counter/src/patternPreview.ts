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

function roundLabel(numbers: number[]): string {
  const first = numbers[0];
  const last = numbers[numbers.length - 1];
  if (first === last) return `R${first}`;
  if (numbers.length === last - first + 1) return `R${first} to R${last}`;
  if (numbers.length === 2) return `R${first}, R${last}`;
  return `R${first}, R${numbers[1]} … R${last}`;
}

/** A range shares a row when its group and stitch counts and annotations match. */
export function previewRows(rounds: PatternRound[]): PreviewRow[] {
  const variants = new Map<string, { numbers: number[]; row: Omit<PreviewRow, 'label'> }>();
  for (const round of rounds) {
    const groups = round.checkboxes.length;
    const uncounted = round.notes.filter((note) => uncountedStep(note) !== null);
    const key = JSON.stringify([round.line, groups, round.total, round.inMR, uncounted]);
    const variant = variants.get(key);
    if (variant) variant.numbers.push(round.round);
    else variants.set(key, {
      numbers: [round.round],
      row: { groups, total: round.total, inMR: round.inMR, uncounted, source: round.source },
    });
  }
  return Array.from(variants.values(), ({ numbers, row }) => ({ ...row, label: roundLabel(numbers) }));
}

export function summarizePattern(rounds: PatternRound[]): string {
  if (!rounds.length) return 'No pattern lines.';
  const lines = new Set(rounds.map((round) => round.line)).size;
  const stitches = rounds.reduce((sum, round) => sum + round.total, 0);
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return `${count(rounds.length, 'round', 'rounds')} from ${count(lines, 'line', 'lines')}, ${count(stitches, 'stitch', 'stitches')} in all.`;
}

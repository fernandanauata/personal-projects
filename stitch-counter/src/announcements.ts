import type { CounterAction, Position } from './counter.ts';

/**
 * What to speak after a counting action. Pure, so the wording and the rule "silent while counting"
 * can be tested. Plain taps and group checks return null: the count is not live, so quick counting
 * never talks over itself. Only changes the user cannot hear from the pressed control are spoken.
 */
export interface AnnouncementInput {
  action: CounterAction['type'] | null;
  before: Position;
  after: Position;
  /** The round the action finished, or null. */
  completedRound: number | null;
  /** The position after the action is the end of the last pattern round. */
  patternFinished: boolean;
  /** "All 3 rounds done" for the pattern. */
  allDone: string;
  /** The extra round number after the action, or null when it is a pattern round. */
  extraNumber: number | null;
  /** Target of the round after the action. */
  target: number;
}

function roundName({ after, extraNumber }: AnnouncementInput): string {
  return extraNumber === null ? `Round ${after.round}` : `Extra round ${extraNumber}`;
}

export function announcementFor(input: AnnouncementInput): string | null {
  const { action, before, after, completedRound, patternFinished, allDone, extraNumber, target } = input;
  switch (action) {
    case 'add':
    case 'addBatch':
    case 'checkGroup':
      if (completedRound === null) return null;
      if (patternFinished) return `Pattern complete. ${allDone}.`;
      return after.round === before.round ? `Round ${completedRound} complete` : `Round ${completedRound} complete. ${roundName(input)}`;
    case 'undo':
      return after.round === before.round ? `Undone. ${after.count} of ${target} stitches` : `Back to ${roundName(input).toLowerCase()}`;
    case 'nextRound':
      return extraNumber === null ? roundName(input) : `${roundName(input)}. Not part of the pattern`;
    case 'resetRound':
      return `Round reset. 0 of ${target} stitches`;
    default:
      return null;
  }
}

/** What the Read current count button speaks. */
export function currentCountText(input: {
  round: number; extraNumber: number | null; count: number; target: number; remaining: number; overage: number;
  groupsDone: number | null; groups: number; patternFinished: boolean; allDone: string;
}): string {
  if (input.patternFinished) return `Pattern complete. ${input.allDone}.`;
  const name = input.extraNumber === null ? `Round ${input.round}` : `Extra round ${input.extraNumber}`;
  const left = input.overage > 0 ? `${input.overage} over target` : `${input.remaining} remaining`;
  const groups = input.groups > 0 && input.groupsDone !== null ? `. ${input.groupsDone} of ${input.groups} groups done` : '';
  return `${name}. ${input.count} of ${input.target} stitches, ${left}${groups}`;
}

import type { PatternRound } from './pattern.ts';

export interface Position {
  readonly round: number;
  readonly count: number;
}

/** The pasted text and the rounds parsed from it. Only saved when the text has no errors. */
export interface PatternSettings {
  readonly source: string;
  readonly rounds: readonly PatternRound[];
}

export interface CounterSettings {
  readonly defaultTarget: number;
  readonly autoAdvance: boolean;
  readonly pattern: PatternSettings | null;
}

export interface CounterState {
  readonly version: 2;
  readonly projectId: string;
  readonly counterId: string;
  readonly position: Position;
  readonly history: readonly Position[];
  readonly settings: CounterSettings;
}

export type CounterAction =
  | { type: 'add' }
  | { type: 'addBatch'; round: number }
  | { type: 'checkGroup'; round: number; index: number }
  | { type: 'uncheckGroup'; round: number; index: number }
  | { type: 'nextRound' }
  | { type: 'resetRound' }
  | { type: 'undo' }
  | { type: 'setDefaultTarget'; target: number }
  | { type: 'setAutoAdvance'; enabled: boolean };

export interface Transition {
  readonly state: CounterState;
  readonly completedRound: number | null;
}

const historyLimit = 50;

export function isPositiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

export function createCounter(projectId: string, counterId: string, defaultTarget: number, startingRound = 1): CounterState {
  if (!isPositiveInteger(defaultTarget)) {
    throw new RangeError('Target must be a positive whole number');
  }
  if (!isPositiveInteger(startingRound)) throw new RangeError('Starting round must be a positive whole number');
  return {
    version: 2,
    projectId,
    counterId,
    position: { round: startingRound, count: 0 },
    history: [],
    settings: { defaultTarget, autoAdvance: false, pattern: null },
  };
}

export function patternRoundAt(settings: CounterSettings, round: number): PatternRound | null {
  return settings.pattern?.rounds.find((entry) => entry.round === round) ?? null;
}

/** Index of the first checkbox not yet reached by the count, or -1 when every group is done. */
export function currentGroupIndex(patternRound: PatternRound, count: number): number {
  return patternRound.checkboxes.findIndex((box) => box.end > count);
}

export function lastPatternRound(settings: CounterSettings): number {
  return settings.pattern?.rounds.reduce((last, entry) => Math.max(last, entry.round), 0) ?? 0;
}

/** How many rounds the pattern has. Round labels may skip, as in R1, R2, R4, so this is not the last label. */
export function patternRoundCount(settings: CounterSettings): number {
  return settings.pattern?.rounds.length ?? 0;
}

export function getProgress({ position, settings }: CounterState) {
  const patternRound = patternRoundAt(settings, position.round);
  const target = patternRound?.total ?? settings.defaultTarget;
  const last = lastPatternRound(settings);
  return {
    target,
    remaining: Math.max(0, target - position.count),
    overage: Math.max(0, position.count - target),
    patternRound,
    /** The group that checking a group would complete, or -1. */
    currentGroup: patternRound ? currentGroupIndex(patternRound, position.count) : -1,
    /** True when the last pattern round has reached its total. Counting stops here until Keep counting. */
    patternFinished: patternRound !== null && position.round === last && position.count >= target,
    /** True once the position is past the last round of a saved pattern, after Keep counting. */
    pastPattern: last > 0 && position.round > last,
  };
}

function move(state: CounterState, position: Position, completedRound: number | null = null): Transition {
  return {
    state: {
      ...state,
      position,
      history: [...state.history.slice(1 - historyLimit), state.position],
    },
    completedRound,
  };
}

/**
 * Where focus goes after the round changes. A group check that finishes a round moves focus to the
 * new round's current group, or to Add stitch when that round has no checklist. Other actions keep
 * focus on the control that was pressed, since it is still on screen.
 */
export function focusAfterRoundChange(fromChecklist: boolean, hasCurrentGroup: boolean): 'group' | 'add' | null {
  if (!fromChecklist) return null;
  return hasCurrentGroup ? 'group' : 'add';
}

export function transition(state: CounterState, action: CounterAction): Transition {
  const { position, history, settings } = state;
  const { round, count } = position;
  const unchanged = { state, completedRound: null };

  switch (action.type) {
    case 'add':
    case 'addBatch':
    case 'checkGroup': {
      if (count === Number.MAX_SAFE_INTEGER) return unchanged;
      const { target, remaining, patternRound, currentGroup, patternFinished } = getProgress(state);
      // A finished pattern stops counting until Keep counting, so a quick second tap on the last stitch adds nothing.
      if (patternFinished) return unchanged;
      let nextCount = count + 1;
      if (action.type === 'addBatch') {
        if (action.round !== round || remaining === 0) return unchanged;
        nextCount = count + Math.min(10, remaining);
      } else if (action.type === 'checkGroup') {
        // Only the current group can be checked, so a stale tap cannot check the next one.
        if (!patternRound || action.round !== round || currentGroup < 0 || action.index !== currentGroup) return unchanged;
        nextCount = patternRound.checkboxes[currentGroup].end;
      }
      const completedRound = nextCount === target ? round : null;
      // A pattern round always advances, except the last one, which stays put to show the pattern is finished.
      const advances = patternRound !== null ? round !== lastPatternRound(settings) : settings.autoAdvance;
      const nextPosition = completedRound !== null && advances && round < Number.MAX_SAFE_INTEGER
        ? { round: round + 1, count: 0 }
        : { round, count: nextCount };
      return move(state, nextPosition, completedRound);
    }
    case 'uncheckGroup': {
      const boxes = patternRoundAt(settings, round)?.checkboxes;
      // Only a finished group in this round can be unchecked. Later groups clear with it, since all read one count.
      if (action.round !== round || !boxes?.[action.index] || boxes[action.index].end > count) return unchanged;
      return move(state, { round, count: action.index > 0 ? boxes[action.index - 1].end : 0 });
    }
    case 'nextRound':
      return round === Number.MAX_SAFE_INTEGER ? unchanged : move(state, { round: round + 1, count: 0 });
    case 'resetRound':
      return count === 0 ? unchanged : move(state, { round, count: 0 });
    case 'undo': {
      const previous = history.at(-1);
      return previous
        ? { state: { ...state, position: previous, history: history.slice(0, -1) }, completedRound: null }
        : unchanged;
    }
    case 'setDefaultTarget':
      if (!isPositiveInteger(action.target) || action.target === settings.defaultTarget) return unchanged;
      return {
        state: { ...state, settings: { ...settings, defaultTarget: action.target } },
        completedRound: null,
      };
    case 'setAutoAdvance':
      return action.enabled === settings.autoAdvance
        ? unchanged
        : {
            state: { ...state, settings: { ...settings, autoAdvance: action.enabled } },
            completedRound: null,
          };
  }
}

export interface Position {
  readonly round: number;
  readonly count: number;
}

export interface CounterSettings {
  readonly defaultTarget: number;
  readonly roundTargets: Readonly<Partial<Record<number, number>>>;
  readonly autoAdvance: boolean;
}

export interface CounterState {
  readonly version: 1;
  readonly projectId: string;
  readonly counterId: string;
  readonly position: Position;
  readonly history: readonly Position[];
  readonly settings: CounterSettings;
}

export type CounterAction =
  | { type: 'add' }
  | { type: 'nextRound' }
  | { type: 'resetRound' }
  | { type: 'undo' }
  | { type: 'setDefaultTarget'; target: number }
  | { type: 'setRoundTarget'; round: number; target: number | null }
  | { type: 'setAutoAdvance'; enabled: boolean };

export interface Transition {
  readonly state: CounterState;
  readonly completedRound: number | null;
}

const historyLimit = 50;

export function isPositiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

export function createCounter(projectId: string, counterId: string, defaultTarget: number): CounterState {
  if (!isPositiveInteger(defaultTarget)) {
    throw new RangeError('Target must be a positive whole number');
  }
  return {
    version: 1,
    projectId,
    counterId,
    position: { round: 1, count: 0 },
    history: [],
    settings: { defaultTarget, roundTargets: {}, autoAdvance: false },
  };
}

export function getProgress({ position, settings }: CounterState) {
  const target = settings.roundTargets[position.round] ?? settings.defaultTarget;
  return {
    target,
    remaining: Math.max(0, target - position.count),
    overage: Math.max(0, position.count - target),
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

export function transition(state: CounterState, action: CounterAction): Transition {
  const { position, history, settings } = state;
  const { round, count } = position;
  const unchanged = { state, completedRound: null };

  switch (action.type) {
    case 'add': {
      if (count === Number.MAX_SAFE_INTEGER) return unchanged;

      const nextCount = count + 1;
      const completedRound = nextCount === getProgress(state).target ? round : null;
      const nextPosition = completedRound !== null && settings.autoAdvance && round < Number.MAX_SAFE_INTEGER
        ? { round: round + 1, count: 0 }
        : { round, count: nextCount };
      return move(state, nextPosition, completedRound);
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
    case 'setRoundTarget': {
      const { round, target } = action;
      if (!isPositiveInteger(round) || (target !== null && !isPositiveInteger(target))) return unchanged;
      if ((settings.roundTargets[round] ?? null) === target) return unchanged;

      const roundTargets = { ...settings.roundTargets };
      if (target === null) delete roundTargets[round];
      else roundTargets[round] = target;

      return {
        state: { ...state, settings: { ...settings, roundTargets } },
        completedRound: null,
      };
    }
    case 'setAutoAdvance':
      return action.enabled === settings.autoAdvance
        ? unchanged
        : {
            state: { ...state, settings: { ...settings, autoAdvance: action.enabled } },
            completedRound: null,
          };
  }
}

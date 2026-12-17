import { isPositiveInteger } from './counter.ts';
import type { CounterState, Position } from './counter.ts';
import { MAX_CHECKBOXES, MAX_INPUT_CHARS, MAX_ROUND_NUMBER, MAX_ROUNDS, parsePattern } from './pattern.ts';
import type { PatternRound } from './pattern.ts';

export interface Project extends CounterState {
  name: string;
  notes: string;
  archived: boolean;
}

/** Pages that can be reopened at launch. Settings is left out, so a launch never lands on it. */
export const resumePages = ['Projects', 'Counter', 'Setup', 'Rounds'] as const;
export type ResumePage = typeof resumePages[number];

export interface Preferences {
  sound: boolean;
  keepScreenAwake: boolean;
  /** The project last opened, or null. It may no longer exist, so check it at launch. */
  lastProject: string | null;
  lastPage: ResumePage;
}

/**
 * Returns null for an unusable record. Resume is only a convenience, so a missing, unknown or bad
 * resume field falls back to its default instead: no remembered project, and the Counter page.
 * This also covers data saved before C5 and pages a later version may add.
 */
export function normalizePreferences(value: unknown): Preferences | null {
  if (!record(value) || typeof value.sound !== 'boolean' || typeof value.keepScreenAwake !== 'boolean') return null;
  const lastProject = typeof value.lastProject === 'string' ? value.lastProject : null;
  const lastPage = (resumePages as readonly unknown[]).includes(value.lastPage) ? value.lastPage as ResumePage : 'Counter';
  return { sound: value.sound, keepScreenAwake: value.keepScreenAwake, lastProject, lastPage };
}

export interface Backup {
  version: 2;
  projects: Project[];
  preferences: Preferences;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && isPositiveInteger(value);
}

function position(value: unknown): value is Position {
  return record(value) && positive(value.round) && typeof value.count === 'number'
    && Number.isSafeInteger(value.count) && value.count >= 0;
}

interface LegacyProject {
  version: 1;
  projectId: string;
  counterId: string;
  name: string;
  notes: string;
  archived: boolean;
  position: Position;
  history: Position[];
  settings: {
    defaultTarget: number;
    autoAdvance: boolean;
    roundTargets: Record<string, number>;
    roundGuides?: Record<string, { instruction: string; repeats: number }>;
  };
}

function validLegacyProject(value: unknown): value is LegacyProject {
  if (!record(value) || value.version !== 1
    || typeof value.projectId !== 'string' || !value.projectId.trim()
    || typeof value.counterId !== 'string' || !value.counterId.trim()
    || typeof value.name !== 'string' || !value.name.trim()
    || typeof value.notes !== 'string' || typeof value.archived !== 'boolean'
    || !position(value.position) || !Array.isArray(value.history)
    || value.history.length > 50 || !value.history.every(position)) return false;

  const settings = value.settings;
  if (!(record(settings) && positive(settings.defaultTarget)
    && typeof settings.autoAdvance === 'boolean' && record(settings.roundTargets)
    && Object.entries(settings.roundTargets).every(([round, target]) =>
      positive(Number(round)) && String(Number(round)) === round && positive(target)))) return false;
  const guides = settings.roundGuides;
  if (guides === undefined) return true;
  const targets = settings.roundTargets;
  return record(guides) && Object.entries(guides).every(([round, guide]) => {
    const target = targets[round];
    return positive(target) && record(guide) && typeof guide.instruction === 'string'
      && Boolean(guide.instruction.trim())
      && (guide.repeats === 0 || (positive(guide.repeats) && target % guide.repeats === 0));
  });
}

function validRound(value: unknown): value is PatternRound {
  if (!record(value) || !positive(value.round) || !positive(value.total) || !Array.isArray(value.checkboxes)
    || !value.checkboxes.length) return false;
  let previous = 0;
  for (const box of value.checkboxes) {
    if (!record(box) || !positive(box.end) || box.end <= previous) return false;
    previous = box.end;
  }
  return previous === value.total;
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/**
 * The full check for rounds that come from outside the app, such as an imported backup. It covers
 * every field the screens read, so a hand edited file cannot show "undefined" or a wrong count.
 */
function strictRound(value: PatternRound): boolean {
  if (value.round > MAX_ROUND_NUMBER || typeof value.source !== 'string' || value.checkboxes.length > MAX_CHECKBOXES) return false;
  let previous = 0;
  return value.checkboxes.every((box: unknown) => {
    if (!record(box) || typeof box.label !== 'string' || !box.label.trim() || !positive(box.made)
      || box.end !== previous + box.made || !count(box.itemIndex)
      || !positive(box.repeatNumber) || !positive(box.repeatCount) || box.repeatNumber > box.repeatCount) return false;
    previous = box.end as number;
    return true;
  });
}

/**
 * Checks a version 2 project. The light check runs on every save, so a stricter rule added later can
 * never block counting on data already on the phone. Strict adds the full round check, for imports
 * and Setup saves.
 */
export function validProject(value: unknown, strict = false): value is Project {
  if (!record(value) || value.version !== 2
    || typeof value.projectId !== 'string' || !value.projectId.trim()
    || typeof value.counterId !== 'string' || !value.counterId.trim()
    || typeof value.name !== 'string' || !value.name.trim()
    || typeof value.notes !== 'string' || typeof value.archived !== 'boolean'
    || !position(value.position) || !Array.isArray(value.history)
    || value.history.length > 50 || !value.history.every(position)) return false;

  const settings = value.settings;
  if (!(record(settings) && positive(settings.defaultTarget) && typeof settings.autoAdvance === 'boolean')) return false;
  const pattern = settings.pattern;
  if (pattern === null) return true;
  if (!record(pattern) || typeof pattern.source !== 'string' || !Array.isArray(pattern.rounds)
    || !pattern.rounds.every(validRound)) return false;
  const rounds = pattern.rounds as PatternRound[];
  if (strict && (rounds.length > MAX_ROUNDS || !rounds.every(strictRound))) return false;
  return new Set(rounds.map(({ round }) => round)).size === rounds.length;
}

function noteText(instruction: string, limit: number): string {
  const clean = instruction.replace(/[[\]]/g, (c) => (c === '[' ? '(' : ')')).replace(/\s+/g, ' ').trim();
  return clean ? ` [${clean.slice(0, limit)}]` : '';
}

/** Pattern lines for a version 1 project: `N st` per round target, equal groups for repeat guides. */
function legacyPatternLines(settings: LegacyProject['settings'], withNotes: boolean): Map<number, string> {
  const lines = new Map<number, string>();
  const rounds = Object.keys(settings.roundTargets).map(Number).sort((a, b) => a - b);
  for (const round of rounds) {
    const target = settings.roundTargets[round];
    const guide = settings.roundGuides?.[round];
    const note = guide && withNotes ? noteText(guide.instruction, 400) : '';
    const body = guide && guide.repeats > 0 ? `(${target / guide.repeats} st) x${guide.repeats}` : `${target} st`;
    lines.set(round, `R${round}: ${body}${note}`);
  }
  return lines;
}

/**
 * Upgrade a version 1 project to version 2. Position and Undo history are copied as is.
 * A round that cannot be written as a pattern line (a target over 999 stitches, a round over
 * 9999, or more than 500 rounds) drops back to the default target.
 */
export function migrateProject(project: LegacyProject): Project {
  let lines = legacyPatternLines(project.settings, true);
  let joined = [...lines.values()].join('\n');
  if (joined.length > MAX_INPUT_CHARS) {
    lines = legacyPatternLines(project.settings, false);
    joined = [...lines.values()].join('\n');
  }
  let result = parsePattern(joined);
  if (result.errors.length) {
    const bad = new Set(result.errors.map(({ line }) => line));
    joined = [...lines.values()].filter((_line, index) => !bad.has(index + 1)).join('\n');
    result = parsePattern(joined);
  }
  const { roundTargets: _targets, roundGuides: _guides, ...settings } = project.settings;
  return {
    ...project,
    version: 2,
    settings: {
      ...settings,
      pattern: result.errors.length === 0 && result.rounds.length ? { source: joined, rounds: result.rounds } : null,
    },
  };
}

/** Returns the version 2 project for a valid version 1 or version 2 record, otherwise null. */
export function upgradeProject(value: unknown, strict = false): Project | null {
  if (validLegacyProject(value)) {
    const upgraded = migrateProject(value);
    return validProject(upgraded, strict) ? upgraded : null;
  }
  return validProject(value, strict) ? value : null;
}

export function validateBackup(value: unknown): Backup {
  if (!record(value) || (value.version !== 1 && value.version !== 2) || !Array.isArray(value.projects)
    || !record(value.preferences)) {
    throw new Error('Invalid or unsupported backup');
  }
  // A backup from before C5 has no resume fields, so they take their defaults.
  const preferences = normalizePreferences(value.preferences);
  if (!preferences) throw new Error('Invalid or unsupported backup');

  // A version 1 backup holds version 1 projects. A version 2 backup holds only version 2 projects.
  const wanted = value.version;
  const projects: Project[] = [];
  for (const entry of value.projects) {
    const project = record(entry) && entry.version === wanted ? upgradeProject(entry, true) : null;
    if (!project) throw new Error('Invalid or unsupported backup');
    projects.push(project);
  }
  if (new Set(projects.map(({ projectId }) => projectId)).size !== projects.length
    || new Set(projects.map(({ counterId }) => counterId)).size !== projects.length) {
    throw new Error('Duplicate project or counter IDs');
  }
  return {
    version: 2,
    projects,
    preferences,
  };
}

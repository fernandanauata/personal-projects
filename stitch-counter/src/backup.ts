import { isPositiveInteger } from './counter.ts';
import type { CounterState, Position } from './counter.ts';

export interface Project extends CounterState {
  name: string;
  notes: string;
  archived: boolean;
}

export interface Preferences {
  sound: boolean;
  keepScreenAwake: boolean;
}

export interface Backup {
  version: 1;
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

export function validProject(value: unknown): value is Project {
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

export function validateBackup(value: unknown): Backup {
  if (!record(value) || value.version !== 1 || !Array.isArray(value.projects)
    || !value.projects.every(validProject) || !record(value.preferences)
    || typeof value.preferences.sound !== 'boolean'
    || typeof value.preferences.keepScreenAwake !== 'boolean') {
    throw new Error('Invalid or unsupported backup');
  }

  const projects: Project[] = value.projects;
  if (new Set(projects.map(({ projectId }) => projectId)).size !== projects.length
    || new Set(projects.map(({ counterId }) => counterId)).size !== projects.length) {
    throw new Error('Duplicate project or counter IDs');
  }
  return {
    version: 1,
    projects,
    preferences: {
      sound: value.preferences.sound,
      keepScreenAwake: value.preferences.keepScreenAwake,
    },
  };
}

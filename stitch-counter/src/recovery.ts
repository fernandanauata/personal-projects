import { upgradeProject } from './backup.ts';
import type { Project } from './backup.ts';
import { resumeText } from './rounds.ts';

/**
 * Recovery reads the saved data file (the raw download from the load error screen). It only ever
 * adds projects, so nothing already in the app is replaced, and preferences are never touched.
 */
export const rawDataFormat = 'crochet-counter-raw-data';

export type RecoveryStatus = 'new' | 'copy' | 'same' | 'invalid';

export interface RecoveryEntry {
  /** Position in the file, 1 based, so an invalid project can be found. */
  number: number;
  name: string;
  status: RecoveryStatus;
  /** Where the project stopped. Empty for an invalid project. */
  resume: string;
  /** The project to add, with new IDs for a copy. Absent for same and invalid. */
  project?: Project;
  /** Why the project cannot be recovered, or why it will be a copy. */
  reason?: string;
}

export interface RecoveryPlan {
  entries: RecoveryEntry[];
  exportedAt: string;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True for the saved data file from "Download saved data". */
export function isRawData(value: unknown): boolean {
  return record(value) && value.format === rawDataFormat;
}

/** True for a regular backup, which belongs to Import backup. */
export function looksLikeBackup(value: unknown): boolean {
  return record(value) && Array.isArray(value.projects) && !isRawData(value);
}

function whyInvalid(value: unknown): string {
  if (!record(value)) return 'This record is not a project.';
  if (value.version !== 1 && value.version !== 2) return 'This project was saved by an unknown version of the app.';
  if (typeof value.name !== 'string' || !value.name.trim()) return 'The project has no name.';
  return 'Some saved fields are missing or damaged, so counting could not be trusted.';
}

/**
 * Reads a saved data file against the projects already in the app. Each saved project is new, a copy
 * (its IDs or content clash with a project already here, so it gets new IDs and is never merged), the
 * same project that is already here, or invalid. Throws for a file that is not a saved data file.
 */
export function planRecovery(raw: unknown, existing: readonly Project[], newId: () => string = () => crypto.randomUUID()): RecoveryPlan {
  if (!record(raw) || raw.format !== rawDataFormat || !record(raw.stores) || !Array.isArray(raw.stores.counters)) {
    throw new Error('Not a saved data file');
  }
  const counterIds = new Map(existing.map((project) => [project.counterId, project]));
  const projectIds = new Set(existing.map(({ projectId }) => projectId));
  const entries: RecoveryEntry[] = [];

  (raw.stores.counters as unknown[]).forEach((item, index) => {
    const value = record(item) ? item.value : undefined;
    const number = index + 1;
    const label = record(value) && typeof value.name === 'string' && value.name.trim() ? value.name.trim() : `Project ${number}`;
    // Schema 1 saved a single record without a name, which the upgrade also names "My project".
    const prepared = raw.databaseVersion === 1 && record(value) && value.version === 1 && value.name === undefined
      ? { ...value, name: 'My project', notes: '', archived: false }
      : value;
    const project = upgradeProject(prepared, true);
    if (!project) {
      entries.push({ number, name: label, status: 'invalid', resume: '', reason: whyInvalid(value) });
      return;
    }
    const here = counterIds.get(project.counterId);
    if (here && JSON.stringify(here) === JSON.stringify(project)) {
      entries.push({ number, name: project.name, status: 'same', resume: resumeText(project) });
      return;
    }
    const clash = here || projectIds.has(project.projectId);
    const result: Project = clash
      ? { ...project, projectId: newId(), counterId: newId(), name: `${project.name} (recovered)` }
      : project;
    counterIds.set(result.counterId, result);
    projectIds.add(result.projectId);
    entries.push({
      number, name: result.name, status: clash ? 'copy' : 'new', resume: resumeText(result), project: result,
      reason: clash ? 'A different project with the same ID is already here, so this is added as a copy.' : undefined,
    });
  });
  return { entries, exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '' };
}

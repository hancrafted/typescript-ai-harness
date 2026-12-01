import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { projectRootOf } from './bundle';

/** One pinned skill of a skills lock, in the shape of the `skills` CLI lock file (version 2). */
export interface LockEntry {
  source: string;
  ref?: string;
  commit: string;
  sourceType: string;
  skillPath: string;
  computedHash: string;
}

export interface SkillsLock {
  version: 2;
  skills: Record<string, LockEntry>;
}

/** The curated set: which skills of which GitHub source the harness ships. */
export interface CuratedSource {
  source: string;
  skills: string[];
}

/**
 * The port to the outside world for refreshing the lock: it resolves a source's
 * latest commit and produces the lock entries of named skills at one commit.
 * The real adapter (scripts/refresh-skills.ts) talks to GitHub; tests use a fake.
 */
export interface SkillsRegistry {
  latestCommit(source: string): Promise<string>;
  resolve(source: string, commit: string, names: string[]): Promise<Record<string, LockEntry>>;
}

/** The `skills` CLI version that installs and refreshes the lock. Exact, so every run behaves the same. */
export const SKILLS_CLI = 'skills@1.9.1';

const COMMIT = /^[0-9a-f]{40}$/;

/** The committed lock the CLI ships (`assets/skills-lock.json`), resolved like the core bundle. */
export function resolveSkillsLockPath(): string {
  return join(projectRootOf(import.meta.url), 'assets', 'skills-lock.json');
}

export function readSkillsLock(path: string): SkillsLock {
  return JSON.parse(readFileSync(path, 'utf8')) as SkillsLock;
}

/** The lock as written to disk: skills sorted by name, two-space JSON, final newline. */
export function formatLock(lock: SkillsLock): string {
  const skills = Object.fromEntries(Object.entries(lock.skills).sort(([a], [b]) => a.localeCompare(b)));
  return `${JSON.stringify({ version: lock.version, skills }, null, 2)}\n`;
}

function entryProblems(name: string, entry: LockEntry, source: string | undefined): string[] {
  const problems: string[] = [];
  if (!COMMIT.test(entry.commit ?? '')) problems.push(`${name}: no pinned commit`);
  if (entry.skillPath.split('/').includes('in-progress')) problems.push(`${name}: in-progress skill`);
  if (source === undefined) problems.push(`${name}: not in the curated set`);
  else if (source !== entry.source) problems.push(`${name}: source ${entry.source} is not curated`);
  return problems;
}

/** Everything wrong with `lock` against the curated set: unpinned, unknown, missing or in-progress skills. */
export function lockProblems(lock: SkillsLock, curated: CuratedSource[]): string[] {
  const expected = new Map(curated.flatMap(({ source, skills }) => skills.map((name) => [name, source] as const)));
  const problems = Object.entries(lock.skills).flatMap(([name, entry]) =>
    entryProblems(name, entry, expected.get(name)),
  );
  for (const name of expected.keys()) if (!(name in lock.skills)) problems.push(`${name}: missing from the lock`);
  return problems;
}

/** A new lock with every curated skill at the latest commit of its source. Throws when a skill is not found there. */
export async function refreshLock(curated: CuratedSource[], registry: SkillsRegistry): Promise<SkillsLock> {
  const skills: Record<string, LockEntry> = {};
  for (const { source, skills: names } of curated) {
    const commit = await registry.latestCommit(source);
    const entries = await registry.resolve(source, commit, names);
    for (const name of names) {
      const entry = entries[name];
      if (!entry) throw new Error(`${source}@${commit.slice(0, 7)} has no skill "${name}"`);
      skills[name] = { ...entry, commit };
    }
  }
  const lock: SkillsLock = { version: 2, skills };
  const problems = lockProblems(lock, curated);
  if (problems.length) throw new Error(`refreshed lock is invalid:\n${problems.join('\n')}`);
  return lock;
}

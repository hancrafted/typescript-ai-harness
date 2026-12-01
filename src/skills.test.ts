import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Detector } from './facts';
import { CURATED } from './integrations/skills/template';
import { run } from './run';
import {
  formatLock,
  type LockEntry,
  lockProblems,
  readSkillsLock,
  refreshLock,
  resolveSkillsLockPath,
  type SkillsLock,
  type SkillsRegistry,
} from './skills-lock';
import type { Answers, Exec } from './types';

const greenfield: Detector = async () => ({
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  existing: [],
});

const SKILLS: Answers = { integrations: ['husky', 'skills'], husky: { hooks: ['pre-commit', 'pre-push'] } };

let cwd: string;

let calls: string[];

const exec: Exec = async (command, args) => {
  calls.push([command, ...args].join(' '));
};

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-skills-'));
  calls = [];
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const read = (relative: string): string => readFileSync(join(cwd, relative), 'utf8');

describe('success cases', () => {
  describe('shipped skills lock', () => {
    it('pins every curated skill to a commit and lists no in-progress skill', () => {
      // ARRANGE
      const lock = readSkillsLock(resolveSkillsLockPath());

      // ACT
      const problems = lockProblems(lock, CURATED);

      // ASSERT
      expect(problems).toEqual([]);
      expect(Object.keys(lock.skills)).toEqual(expect.arrayContaining(['commit', 'to-review', 'cleanup', 'drive']));
      expect(Object.keys(lock.skills)).toEqual(expect.arrayContaining(['learnings', 'markdown-harness', 'tdd']));
    });

    it('reports an unpinned, in-progress or uncurated entry', () => {
      // ARRANGE
      const entry = readSkillsLock(resolveSkillsLockPath()).skills.commit;
      const lock: SkillsLock = {
        version: 2,
        skills: {
          commit: { ...entry, commit: '' },
          loop: { ...entry, skillPath: 'skills/in-progress/loop/SKILL.md' },
        },
      };

      // ACT
      const problems = lockProblems(lock, CURATED);

      // ASSERT
      expect(problems).toContain('commit: no pinned commit');
      expect(problems).toContain('loop: in-progress skill');
      expect(problems).toContain('loop: not in the curated set');
      expect(problems).toContain('drive: missing from the lock');
    });
  });

  describe('refreshLock', () => {
    const entry = (source: string, commit: string, name: string): LockEntry => ({
      source,
      commit,
      sourceType: 'github',
      skillPath: `skills/${name}/SKILL.md`,
      computedHash: `hash-${name}`,
    });

    const registry = (commits: Record<string, string>, missing: string[] = []): SkillsRegistry => ({
      latestCommit: async (source) => commits[source],
      resolve: async (source, commit, names) =>
        Object.fromEntries(names.filter((n) => !missing.includes(n)).map((n) => [n, entry(source, commit, n)])),
    });

    const LATEST = {
      'hancrafted/skills': 'a'.repeat(40),
      'hancrafted/markdown-harness': 'b'.repeat(40),
      'mattpocock/skills': 'c'.repeat(40),
    };

    it('pins every curated skill to the latest commit of its source', async () => {
      // ARRANGE
      const fake = registry(LATEST);

      // ACT
      const lock = await refreshLock(CURATED, fake);

      // ASSERT
      expect(lock.skills.drive?.commit).toBe(LATEST['hancrafted/skills']);
      expect(lock.skills.tdd?.commit).toBe(LATEST['mattpocock/skills']);
      expect(lock.skills['markdown-harness']?.commit).toBe(LATEST['hancrafted/markdown-harness']);
      expect(formatLock(lock).endsWith('}\n')).toBe(true);
    });
  });

  describe('skills Integration', () => {
    it('writes the lock, ignores local folders and adds yaml', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS, { cwd, exec, detect: greenfield });

      // ASSERT
      expect(readSkillsLock(join(cwd, 'skills-lock.json')).skills.drive?.commit).toMatch(/^[0-9a-f]{40}$/);
      expect(read('.gitignore')).toContain('.worktrees/');
      expect(read('.gitignore')).toContain('.scratch/');
      expect(calls.find((call) => call.startsWith('npm install'))).toContain(' yaml');
    });
  });

  describe('line endings of restored skills', () => {
    it('converts CRLF files below the folder to LF, in order between the commands', async () => {
      // ARRANGE
      const skill = join(cwd, '.agents/skills/drive/SKILL.md');
      const restore: Exec = async (command, args) => {
        calls.push([command, ...args].join(' '));
        if (args.includes('experimental_install')) {
          mkdirSync(join(cwd, '.agents/skills/drive'), { recursive: true });
          writeFileSync(skill, '---\r\nname: drive\r\n---\r\nbody\r\n');
        }
        if (args.includes('setup')) expect(readFileSync(skill, 'utf8')).toBe('---\nname: drive\n---\nbody\n');
      };

      // ACT
      await run(SKILLS, { cwd, exec: restore, detect: greenfield });

      // ASSERT
      expect(readFileSync(skill, 'utf8')).toBe('---\nname: drive\n---\nbody\n');
    });

    it('asks git to check out LF everywhere', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS, { cwd, exec, detect: greenfield });

      // ASSERT
      expect(read('.gitattributes')).toContain('* text=auto eol=lf');
    });
  });
});

describe('failure cases', () => {
  describe('refreshLock', () => {
    const entry = (source: string, commit: string, name: string): LockEntry => ({
      source,
      commit,
      sourceType: 'github',
      skillPath: `skills/${name}/SKILL.md`,
      computedHash: `hash-${name}`,
    });

    const registry = (commits: Record<string, string>, missing: string[] = []): SkillsRegistry => ({
      latestCommit: async (source) => commits[source],
      resolve: async (source, commit, names) =>
        Object.fromEntries(names.filter((n) => !missing.includes(n)).map((n) => [n, entry(source, commit, n)])),
    });

    const LATEST = {
      'hancrafted/skills': 'a'.repeat(40),
      'hancrafted/markdown-harness': 'b'.repeat(40),
      'mattpocock/skills': 'c'.repeat(40),
    };

    it('fails when a curated skill no longer exists upstream', async () => {
      // ARRANGE
      const fake = registry(LATEST, ['wizard']);

      // ACT
      const refresh = refreshLock(CURATED, fake);

      // ASSERT
      await expect(refresh).rejects.toThrow('no skill "wizard"');
    });
  });

  describe('skills Integration', () => {
    it('leaves .husky/commit-msg to the commit skill and keeps the drive guard in a managed block', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS, { cwd, exec, detect: greenfield });

      // ASSERT
      expect(() => read('.husky/commit-msg')).toThrow();
      expect(read('.husky/pre-commit')).toBe(
        '# harness:begin drive\nnode .agents/skills/drive/scripts/drive.ts guard\n# harness:end drive\n\n# harness:begin checks\nnpx lint-staged\n# harness:end checks\n',
      );
    });
  });
});

describe('edge cases', () => {
  describe('skills Integration', () => {
    it('installs from the lock, then sets drive up without prompts, then wires the commit gate', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS, { cwd, exec, detect: greenfield });

      // ASSERT
      const restore = calls.findIndex((call) => call.includes('experimental_install'));
      const drive = calls.indexOf(
        'node .agents/skills/drive/scripts/drive.ts setup --approve-learnings --agent-type archgate:developer',
      );
      const gate = calls.indexOf('sh .agents/skills/commit/scripts/setup-husky');
      expect(calls.indexOf('npx husky')).toBeLessThan(restore);
      expect(restore).toBeLessThan(drive);
      expect(drive).toBeLessThan(gate);
      expect(calls[restore]).toMatch(/skills@\d+\.\d+\.\d+ experimental_install/);
    });

    it('never enables the Matt Pocock plugin', async () => {
      // ARRANGE
      // ACT
      await run(SKILLS, { cwd, exec, detect: greenfield });

      // ASSERT
      expect(calls.join('\n')).not.toContain('plugin');
      expect(() => read('.claude/settings.json')).toThrow();
    });
  });
});

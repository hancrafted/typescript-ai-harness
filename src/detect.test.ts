import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { detect } from './detect';
import { run } from './run';
import type { Exec } from './types';

let cwd: string;

const exec: Exec = async () => undefined;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-detect-'));
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const git = (...args: string[]): void => {
  const env = { ...process.env, GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined };
  spawnSync('git', args, { cwd, env, stdio: 'ignore' });
};

const touch = (relative: string, contents = ''): void => {
  mkdirSync(join(cwd, relative, '..'), { recursive: true });
  writeFileSync(join(cwd, relative), contents);
};

const pkg = (value: object): void => touch('package.json', JSON.stringify(value));

const remote = (url: string, branch = 'trunk'): void => {
  git('init', '--quiet');
  git('remote', 'add', 'origin', url);
  git('symbolic-ref', 'refs/remotes/origin/HEAD', `refs/remotes/origin/${branch}`);
};

const ANSWERS = { integrations: [] };

describe('success cases', () => {
  describe('detect', () => {
    it('reads default branch from origin/HEAD, host from the remote, npm from the lockfile', async () => {
      // ARRANGE
      remote('git@github.com:acme/app.git', 'trunk');
      touch('package-lock.json', '{}');
      // ACT
      const facts = await detect(cwd);
      // ASSERT
      expect(facts).toMatchObject({ defaultBranch: 'trunk', host: 'github', packageManager: 'npm' });
    });

    it('accepts an https GitHub remote', async () => {
      // ARRANGE
      remote('https://github.com/acme/app.git');
      // ACT
      const actual = (await detect(cwd)).host;
      // ASSERT
      expect(actual).toBe('github');
    });

    it('defaults to npm, no host and main for a bare directory', async () => {
      // ARRANGE
      // ACT
      const actual = await detect(cwd);
      // ASSERT
      expect(actual).toMatchObject({ defaultBranch: 'main', host: 'none', packageManager: 'npm' });
    });

    it('reports API-dependent tools found in package.json', async () => {
      // ARRANGE
      pkg({ devDependencies: { 'ts-jest': '1.0.0', typedoc: '1.0.0', left: '1.0.0' } });
      // ACT
      const actual = (await detect(cwd)).apiDependentTools;
      // ASSERT
      expect(actual).toEqual(['ts-jest', 'typedoc']);
    });
  });

  describe('detect — TypeScript facts', () => {
    it('reads the major version of the declared TypeScript range', async () => {
      // ARRANGE
      pkg({ devDependencies: { typescript: '~7.0.2' } });
      // ACT
      const actual = (await detect(cwd)).typescriptMajor;
      // ASSERT
      expect(actual).toBe(7);
    });

    it('prefers the installed TypeScript over the declared range', async () => {
      // ARRANGE
      pkg({ devDependencies: { typescript: '^5.0.0' } });
      // ACT
      touch('node_modules/typescript/package.json', JSON.stringify({ version: '6.0.3' }));
      // ASSERT
      expect((await detect(cwd)).typescriptMajor).toBe(6);
    });

    it('does not report tsup when its config switches type declarations off', async () => {
      // ARRANGE
      pkg({ devDependencies: { tsup: '8.0.0' } });
      // ACT
      touch('tsup.config.ts', '// dts: true is off here\nexport default { entry: ["src/index.ts"], dts: false };');
      // ASSERT
      expect((await detect(cwd)).apiDependentTools).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('run', () => {
    it.each([
      ['pnpm-lock.yaml', 'pnpm'],
      ['yarn.lock', 'yarn'],
      ['bun.lock', 'bun'],
    ])('stops on %s before any write', async (lockfile, name) => {
      // ARRANGE
      touch(lockfile);
      // ACT
      // ASSERT
      await expect(run(ANSWERS, { cwd, exec })).rejects.toThrow(new RegExp(`${name}.*not supported`, 's'));
      expect(existsSync(join(cwd, '.npmrc'))).toBe(false);
      expect(existsSync(join(cwd, 'package.json'))).toBe(false);
    });

    it('stops on a GitLab remote', async () => {
      // ARRANGE
      remote('https://gitlab.com/acme/app.git');
      // ACT
      // ASSERT
      await expect(run(ANSWERS, { cwd, exec })).rejects.toThrow(/gitlab.*not supported/s);
      expect(existsSync(join(cwd, 'harness.config.json'))).toBe(false);
    });

    it.each([
      ['.archgate/config.json', '.archgate/'],
      ['eslint.config.mjs', 'eslint.config.mjs'],
      ['.eslintrc.json', '.eslintrc.json'],
    ])('stops on existing %s, names it and points to the update skill', async (file, named) => {
      // ARRANGE
      touch(file, '{}');
      // ACT
      const attempt = run(ANSWERS, { cwd, exec });
      // ASSERT
      await expect(attempt).rejects.toThrow(named);
      await expect(attempt).rejects.toThrow('npx skills add hancrafted/typescript-ai-harness --skill harness-update');
      expect(existsSync(join(cwd, '.npmrc'))).toBe(false);
    });

    it('stops on an installed typescript-eslint', async () => {
      // ARRANGE
      pkg({ devDependencies: { 'typescript-eslint': '^8.0.0' } });
      // ACT
      // ASSERT
      await expect(run(ANSWERS, { cwd, exec })).rejects.toThrow(/typescript-eslint/);
      expect(existsSync(join(cwd, 'harness.config.json'))).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('detect — TypeScript facts', () => {
    it('has no TypeScript major when none is declared or installed', async () => {
      // ARRANGE
      pkg({});
      // ACT
      const actual = (await detect(cwd)).typescriptMajor;
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('treats a dist-tag range as the newest so it is never downgraded', async () => {
      // ARRANGE
      pkg({ devDependencies: { typescript: 'latest' } });
      // ACT
      const actual = (await detect(cwd)).typescriptMajor;
      // ASSERT
      expect(actual).toBeGreaterThanOrEqual(7);
    });

    it('reports tsup only when its config builds type declarations', async () => {
      // ARRANGE
      pkg({ devDependencies: { tsup: '8.0.0' } });
      // ACT
      touch('tsup.config.ts', 'export default { entry: ["src/index.ts"] };');
      // ASSERT
      expect((await detect(cwd)).apiDependentTools).toEqual([]);
      touch('tsup.config.ts', 'export default { entry: ["src/index.ts"], dts: true };');
      expect((await detect(cwd)).apiDependentTools).toEqual(['tsup (dts)']);
    });
  });

  describe('detect', () => {
    it('treats an unreadable package.json as having no dependencies', async () => {
      // ARRANGE
      touch('package.json', '{ not json');
      // ACT
      const actual = (await detect(cwd)).apiDependentTools;
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

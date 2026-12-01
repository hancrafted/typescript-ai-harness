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

describe('detect — success cases', () => {
  it('reads default branch from origin/HEAD, host from the remote, npm from the lockfile', async () => {
    remote('git@github.com:acme/app.git', 'trunk');
    touch('package-lock.json', '{}');
    const facts = await detect(cwd);
    expect(facts).toMatchObject({ defaultBranch: 'trunk', host: 'github', packageManager: 'npm' });
  });

  it('accepts an https GitHub remote', async () => {
    remote('https://github.com/acme/app.git');
    expect((await detect(cwd)).host).toBe('github');
  });

  it('defaults to npm, no host and main for a bare directory', async () => {
    expect(await detect(cwd)).toMatchObject({ defaultBranch: 'main', host: 'none', packageManager: 'npm' });
  });

  it('reports API-dependent tools found in package.json', async () => {
    pkg({ devDependencies: { 'ts-jest': '1.0.0', typedoc: '1.0.0', left: '1.0.0' } });
    expect((await detect(cwd)).apiDependentTools).toEqual(['ts-jest', 'typedoc']);
  });
});

describe('detect — TypeScript facts', () => {
  it('reads the major version of the declared TypeScript range', async () => {
    pkg({ devDependencies: { typescript: '~7.0.2' } });
    expect((await detect(cwd)).typescriptMajor).toBe(7);
  });

  it('prefers the installed TypeScript over the declared range', async () => {
    pkg({ devDependencies: { typescript: '^5.0.0' } });
    touch('node_modules/typescript/package.json', JSON.stringify({ version: '6.0.3' }));
    expect((await detect(cwd)).typescriptMajor).toBe(6);
  });

  it('has no TypeScript major when none is declared or installed', async () => {
    pkg({});
    expect((await detect(cwd)).typescriptMajor).toBeUndefined();
  });

  it('treats a dist-tag range as the newest so it is never downgraded', async () => {
    pkg({ devDependencies: { typescript: 'latest' } });
    expect((await detect(cwd)).typescriptMajor).toBeGreaterThanOrEqual(7);
  });

  it('reports tsup only when its config builds type declarations', async () => {
    pkg({ devDependencies: { tsup: '8.0.0' } });
    touch('tsup.config.ts', 'export default { entry: ["src/index.ts"] };');
    expect((await detect(cwd)).apiDependentTools).toEqual([]);
    touch('tsup.config.ts', 'export default { entry: ["src/index.ts"], dts: true };');
    expect((await detect(cwd)).apiDependentTools).toEqual(['tsup (dts)']);
  });

  it('does not report tsup when its config switches type declarations off', async () => {
    pkg({ devDependencies: { tsup: '8.0.0' } });
    touch('tsup.config.ts', '// dts: true is off here\nexport default { entry: ["src/index.ts"], dts: false };');
    expect((await detect(cwd)).apiDependentTools).toEqual([]);
  });
});

describe('run — failure cases', () => {
  it.each([
    ['pnpm-lock.yaml', 'pnpm'],
    ['yarn.lock', 'yarn'],
    ['bun.lock', 'bun'],
  ])('stops on %s before any write', async (lockfile, name) => {
    touch(lockfile);
    await expect(run(ANSWERS, { cwd, exec })).rejects.toThrow(new RegExp(`${name}.*not supported`, 's'));
    expect(existsSync(join(cwd, '.npmrc'))).toBe(false);
    expect(existsSync(join(cwd, 'package.json'))).toBe(false);
  });

  it('stops on a GitLab remote', async () => {
    remote('https://gitlab.com/acme/app.git');
    await expect(run(ANSWERS, { cwd, exec })).rejects.toThrow(/gitlab.*not supported/s);
    expect(existsSync(join(cwd, 'harness.config.json'))).toBe(false);
  });

  it.each([
    ['.archgate/config.json', '.archgate/'],
    ['eslint.config.mjs', 'eslint.config.mjs'],
    ['.eslintrc.json', '.eslintrc.json'],
  ])('stops on existing %s, names it and points to the update skill', async (file, named) => {
    touch(file, '{}');
    const attempt = run(ANSWERS, { cwd, exec });
    await expect(attempt).rejects.toThrow(named);
    await expect(attempt).rejects.toThrow('npx skills add hancrafted/typescript-ai-harness --skill harness-update');
    expect(existsSync(join(cwd, '.npmrc'))).toBe(false);
  });

  it('stops on an installed typescript-eslint', async () => {
    pkg({ devDependencies: { 'typescript-eslint': '^8.0.0' } });
    await expect(run(ANSWERS, { cwd, exec })).rejects.toThrow(/typescript-eslint/);
    expect(existsSync(join(cwd, 'harness.config.json'))).toBe(false);
  });
});

describe('detect — edge cases', () => {
  it('treats an unreadable package.json as having no dependencies', async () => {
    touch('package.json', '{ not json');
    expect((await detect(cwd)).apiDependentTools).toEqual([]);
  });
});

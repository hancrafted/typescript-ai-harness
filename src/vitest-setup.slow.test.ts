import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runGit } from './test-git';

const REPOSITORY_ROOT = path.join(import.meta.dirname, '..');
const SETUP_FILE = path.join(REPOSITORY_ROOT, 'vitest.setup.ts');
const VITEST_BIN = path.join(REPOSITORY_ROOT, 'node_modules', 'vitest', 'vitest.mjs');

const PROBE = `
import { execFileSync } from 'node:child_process';

globalThis.it('asks git without the hook variables', () => {
  const leaked = Object.keys(process.env).filter((name) => process.env.LEAK_NAMES?.split(',').includes(name));
  expect(leaked).toEqual([]);
  execFileSync('git', ['config', 'core.bare', 'true'], { cwd: process.env.PROBE_TARGET });
});
`;

let project: string;
let sentinel: string;
let target: string;

beforeEach(() => {
  project = mkdtempSync(path.join(tmpdir(), 'harness-setup-project-'));
  sentinel = mkdtempSync(path.join(tmpdir(), 'harness-setup-sentinel-'));
  target = mkdtempSync(path.join(tmpdir(), 'harness-setup-target-'));
  runGit(sentinel, 'init', '--quiet');
  runGit(target, 'init', '--quiet');
  writeFileSync(path.join(project, 'probe.test.ts'), PROBE);
});

afterEach(() => {
  for (const dir of [project, sentinel, target]) rmSync(dir, { recursive: true, force: true });
});

const gitsOwnVariables = (): string[] =>
  execFileSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);

function runProbe(withSetup: boolean, leaked: Record<string, string>): number {
  const setupFiles = withSetup ? [SETUP_FILE] : [];
  const config = `export default { test: { globals: true, include: ['probe.test.ts'], setupFiles: ${JSON.stringify(setupFiles)} } };\n`;
  writeFileSync(path.join(project, 'vitest.config.mjs'), config);
  const env = {
    ...process.env,
    ...leaked,
    LEAK_NAMES: Object.keys(leaked).join(','),
    PROBE_TARGET: target,
  };
  return (
    spawnSync(process.execPath, [VITEST_BIN, 'run', '--config', 'vitest.config.mjs'], {
      cwd: project,
      env,
      encoding: 'utf8',
    }).status ?? -1
  );
}

const bareOf = (dir: string): string => runGit(dir, 'config', '--local', 'core.bare');

describe('success cases', () => {
  describe('vitest.setup.ts', () => {
    it('keeps a test from writing into the repository that GIT_DIR points at', () => {
      // ARRANGE
      const leaked = { GIT_DIR: path.join(sentinel, '.git'), GIT_WORK_TREE: sentinel };
      // ACT
      const status = runProbe(true, leaked);
      // ASSERT
      expect(status).toBe(0);
      expect(bareOf(sentinel)).toBe('false');
      expect(bareOf(target)).toBe('true');
    });
  });
});

describe('failure cases', () => {
  describe('vitest.setup.ts', () => {
    it('lets the probe fail when the setup file is missing, so the probe has teeth', () => {
      // ARRANGE
      const leaked = { GIT_DIR: path.join(sentinel, '.git') };
      // ACT
      const status = runProbe(false, leaked);
      // ASSERT
      expect(status).not.toBe(0);
    });
  });
});

describe('edge cases', () => {
  describe('vitest.setup.ts', () => {
    it('removes every variable that git names as repository-local', () => {
      // ARRANGE
      const leaked = Object.fromEntries(gitsOwnVariables().map((name) => [name, path.join(sentinel, '.git')]));
      // ACT
      const status = runProbe(true, leaked);
      // ASSERT
      expect(status).toBe(0);
      expect(bareOf(sentinel)).toBe('false');
    });
  });
});

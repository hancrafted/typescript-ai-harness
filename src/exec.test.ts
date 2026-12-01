import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { realExec } from './exec';
import { runGit } from './test-git';

let sentinel: string;
let target: string;
let savedGitDir: string | undefined;
let savedWorkTree: string | undefined;

beforeEach(() => {
  sentinel = mkdtempSync(join(tmpdir(), 'harness-sentinel-'));
  target = mkdtempSync(join(tmpdir(), 'harness-target-'));
  savedGitDir = process.env.GIT_DIR;
  savedWorkTree = process.env.GIT_WORK_TREE;
  runGit(sentinel, 'init', '--quiet');
});

afterEach(() => {
  if (savedGitDir === undefined) delete process.env.GIT_DIR;
  else process.env.GIT_DIR = savedGitDir;
  if (savedWorkTree === undefined) delete process.env.GIT_WORK_TREE;
  else process.env.GIT_WORK_TREE = savedWorkTree;
  rmSync(sentinel, { recursive: true, force: true });
  rmSync(target, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('realExec', () => {
    it('initialises the target, not the repository that GIT_DIR points at', async () => {
      // ARRANGE
      process.env.GIT_DIR = join(sentinel, '.git');
      const sentinelConfigBefore = readFileSync(join(sentinel, '.git', 'config'), 'utf8');
      // ACT
      await realExec('git', ['init', '--quiet'], { cwd: target });
      // ASSERT
      const sentinelConfigAfter = readFileSync(join(sentinel, '.git', 'config'), 'utf8');
      expect(sentinelConfigAfter).toBe(sentinelConfigBefore);
      expect(existsSync(join(target, '.git'))).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('realExec', () => {
    it('rejects when the command exits non-zero', async () => {
      // ARRANGE
      const failing = ['rev-parse', '--verify', 'no-such-ref'];
      // ACT
      const outcome = realExec('git', failing, { cwd: target });
      // ASSERT
      await expect(outcome).rejects.toThrow('exited with code');
    });
  });
});

describe('edge cases', () => {
  describe('realExec', () => {
    it('keeps core.bare of the sentinel when GIT_WORK_TREE is also set', async () => {
      // ARRANGE
      process.env.GIT_DIR = join(sentinel, '.git');
      process.env.GIT_WORK_TREE = sentinel;
      const bareBefore = runGit(sentinel, 'config', '--local', 'core.bare');
      // ACT
      await realExec('git', ['init', '--quiet'], { cwd: target });
      // ASSERT
      const bareAfter = runGit(sentinel, 'config', '--local', 'core.bare');
      expect(bareAfter).toBe(bareBefore);
    });
  });
});

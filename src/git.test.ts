import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { isInsideGitWorkTree } from './git';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'harness-git-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('isInsideGitWorkTree', () => {
    it('is true when the directory itself holds a .git directory', () => {
      // ARRANGE
      mkdirSync(join(root, '.git'));
      // ACT
      const actual = isInsideGitWorkTree(root);
      // ASSERT
      expect(actual).toBe(true);
    });

    it('is true when .git is a file (worktree / submodule)', () => {
      // ARRANGE
      writeFileSync(join(root, '.git'), 'gitdir: /elsewhere/.git/worktrees/x\n');
      // ACT
      const actual = isInsideGitWorkTree(root);
      // ASSERT
      expect(actual).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('isInsideGitWorkTree', () => {
    it('is false for a directory with no enclosing repo', () => {
      // ARRANGE
      // ACT
      const actual = isInsideGitWorkTree(root);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('isInsideGitWorkTree', () => {
    it('is true for a subdirectory of a repo — so apply never nests a new repo', () => {
      // ARRANGE
      mkdirSync(join(root, '.git'));
      const sub = join(root, 'packages', 'app');
      // ACT
      mkdirSync(sub, { recursive: true });
      // ASSERT
      expect(isInsideGitWorkTree(sub)).toBe(true);
    });
  });
});
